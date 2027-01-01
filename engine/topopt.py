"""SIMP compliance minimisation with density filter, Heaviside projection and OC."""
import time

import numpy as np
from scipy import sparse
from scipy.spatial import cKDTree

from .fea import Model

EMIN = 1e-9
ETA = 0.5
# Robust formulation (Wang, Lazarov, Sigmund 2011): optimise the eroded design, constrain the
# dilated volume, manufacture the intermediate one. This is what enforces a minimum member width.
ETA_ERODED, ETA_DILATED = 0.7, 0.3
# (penalty p, projection sharpness beta, iteration cap, move limit)
COLD_SCHEDULE = [(1.0, 1, 30, 0.2), (2.0, 1, 30, 0.2), (3.0, 1, 40, 0.2), (3.0, 2, 40, 0.15),
                 (3.0, 4, 40, 0.1), (3.0, 8, 40, 0.08), (3.0, 16, 150, 0.05)]
# Used when the starting design is already near a solution (warm start experiment).
SHORT_SCHEDULE = [(3.0, 2, 30, 0.15), (3.0, 4, 30, 0.1), (3.0, 8, 30, 0.08), (3.0, 16, 150, 0.05)]
TOL = 0.01


class Cancelled(Exception):
    pass


def filter_matrix(centres: np.ndarray, rmin: float, h: float | None = None):
    """Cone filter. With `h` given, space outside the part counts as void (Clausen and
    Andreassen 2017): without this, members along the boundary can be thinner than rmin."""
    tree = cKDTree(centres)
    d = tree.sparse_distance_matrix(tree, rmin, output_type="coo_matrix")
    w = sparse.csr_matrix((np.maximum(0.0, rmin - d.data), (d.row, d.col)), shape=d.shape)
    if h is None:
        total = np.asarray(w.sum(1)).ravel()
    else:
        k = np.arange(-int(rmin / h), int(rmin / h) + 1) * h
        full = np.maximum(0.0, rmin - np.hypot(*np.meshgrid(k, k))).sum()
        total = np.full(len(centres), full)
    return sparse.diags(1.0 / total) @ w


def project(x, beta, eta=ETA):
    if beta <= 0:                       # no projection (classic density filter)
        return np.array(x, float)
    den = np.tanh(beta * eta) + np.tanh(beta * (1 - eta))
    return (np.tanh(beta * eta) + np.tanh(beta * (x - eta))) / den


def dproject(x, beta, eta=ETA):
    if beta <= 0:
        return np.ones_like(x)
    den = np.tanh(beta * eta) + np.tanh(beta * (1 - eta))
    return beta * (1 - np.tanh(beta * (x - eta)) ** 2) / den


class Simp:
    def __init__(self, model: Model, E0: float, rmin: float, solid=None, void=None, robust=False,
                 boundary_padding=False):
        ne = model.grid.ne
        self.model, self.E0, self.robust = model, E0, robust
        self.solid = np.zeros(ne, bool) if solid is None else solid.copy()
        self.void = np.zeros(ne, bool) if void is None else void & ~self.solid
        self.design = ~(self.solid | self.void)
        self.H = filter_matrix(model.grid.centres, rmin, model.grid.h if boundary_padding else None)
        self.Ht = self.H.T.tocsr()

    def physical(self, x, beta, eta=ETA):
        rho = project(self.H @ x, beta, eta)
        rho[self.solid], rho[self.void] = 1.0, 0.0
        return rho

    def modulus(self, rho, p):
        return self.E0 * (EMIN + rho ** p * (1 - EMIN))

    def evaluate(self, x, p, beta):
        """Compliance and its gradient with respect to the design variables."""
        eta = ETA_ERODED if self.robust else ETA
        rho = self.physical(x, beta, eta)
        U = self.model.solve(self.modulus(rho, p))
        c = float(self.model.F @ U)
        dc_drho = -p * rho ** (p - 1) * self.E0 * (1 - EMIN) * self.model.unit_energy(U)
        return c, self._chain(x, beta, dc_drho, eta), rho, U

    def _chain(self, x, beta, dphys, eta=ETA):
        d = np.where(self.design, dphys * dproject(self.H @ x, beta, eta), 0.0)
        return self.Ht @ d

    def run(self, volume_fraction: float, schedule=None, x0=None, callback=None):
        """Volume fraction refers to the whole part (passive solid included)."""
        schedule = schedule or COLD_SCHEDULE
        ne = self.model.grid.ne
        target = volume_fraction * ne
        lowest, highest = self.solid.sum(), ne - self.void.sum()
        if not 0 < volume_fraction < 1:
            raise ValueError("Volume fraction must be between 0 and 1")
        if target <= lowest * 1.02:
            raise ValueError(f"Volume fraction {volume_fraction:.2f} is not above the keep-solid "
                             f"regions ({lowest / ne:.2f} of the part)")
        if target >= highest:
            raise ValueError("Volume fraction leaves no material to remove")

        start = np.clip((target - lowest) / max(self.design.sum(), 1), 0, 1)
        x = np.full(ne, start) if x0 is None else np.clip(np.asarray(x0, float), 0, 1)
        x = x.copy()
        x[self.solid], x[self.void] = 1.0, 0.0

        history, it, t0, converged = [], 0, time.perf_counter(), False
        for stage, (p, beta, cap, move) in enumerate(schedule):
            converged = False
            current_move = move
            prev_dx = None
            # Per-variable step limits, halved where a variable oscillates.
            step = np.full(ne, current_move)
            for _ in range(cap):
                it += 1
                c, dc, _rho, _U = self.evaluate(x, p, beta)
                rho = self.physical(x, beta)
                if self.robust:
                    v_eta = ETA_DILATED
                    dilated = self.physical(x, beta, v_eta).sum()
                    v_target = target * dilated / max(rho.sum(), 1e-12)
                else:
                    v_eta, v_target = ETA, target
                dv = self._chain(x, beta, np.ones(ne), v_eta)
                xnew = self._oc_update(x, dc, dv, step, beta, v_target, v_eta)
                dx = xnew - x
                if prev_dx is not None:
                    flip = dx * prev_dx < 0
                    step = np.where(flip, step * 0.6, np.minimum(step * 1.1, current_move))
                prev_dx = dx
                new_rho = self.physical(xnew, beta)
                change = float(np.abs(new_rho - rho).max())
                x = xnew
                history.append({"iteration": it, "compliance": c, "volume": float(new_rho.mean()),
                                "change": change, "p": p, "beta": beta})
                if callback and callback(history[-1], new_rho) is False:
                    raise Cancelled()
                if change < TOL and _ >= 4:
                    converged = True
                    break

        p, beta = schedule[-1][0], schedule[-1][1]
        rho = self.physical(x, beta)
        U = self.model.solve(self.modulus(rho, p))
        c = float(self.model.F @ U)
        return {"x": x, "rho": rho, "U": U, "compliance": c, "history": history,
                "iterations": it, "converged": converged, "volume": float(rho.mean()),
                "seconds": time.perf_counter() - t0, "p": p, "beta": beta}

    def _oc_update(self, x, dc, dv, step, beta, target, eta):
        d = self.design
        ratio = np.where(d, np.maximum(-dc, 0) / np.maximum(dv, 1e-30), 0.0)
        lower, upper = np.maximum(x - step, 0), np.minimum(x + step, 1)
        lo, hi = 1e-20, 1e20
        xnew = x.copy()
        while hi / lo > 1 + 1e-9:
            lam = np.sqrt(lo * hi)
            cand = np.clip(x * np.sqrt(ratio / lam), lower, upper)
            xnew = np.where(d, cand, x)
            if self.physical(xnew, beta, eta).sum() > target:
                lo = lam
            else:
                hi = lam
        return xnew
