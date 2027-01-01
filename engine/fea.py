"""Plane-stress linear elasticity on a structured grid of square bilinear quads.

Units: mm, N, MPa. Displacements in mm, compliance in N*mm.
"""
import numpy as np
from scipy import sparse
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import splu

from .profile import PartProfile


class ModelError(ValueError):
    """The model definition cannot be solved (bad supports, loads, geometry)."""


def d_matrix(nu: float) -> np.ndarray:
    """Plane-stress constitutive matrix for unit Young's modulus."""
    return np.array([[1, nu, 0], [nu, 1, 0], [0, 0, (1 - nu) / 2]]) / (1 - nu ** 2)


def b_matrix(xi: float, eta: float, h: float) -> np.ndarray:
    """Strain-displacement matrix of a square Q4 element of side h (nodes CCW)."""
    dn_dxi = np.array([-(1 - eta), (1 - eta), (1 + eta), -(1 + eta)]) / 4
    dn_deta = np.array([-(1 - xi), -(1 + xi), (1 + xi), (1 - xi)]) / 4
    dx, dy = dn_dxi * 2 / h, dn_deta * 2 / h
    b = np.zeros((3, 8))
    b[0, 0::2], b[1, 1::2] = dx, dy
    b[2, 0::2], b[2, 1::2] = dy, dx
    return b


def element_stiffness(nu: float, thickness: float = 1.0) -> np.ndarray:
    """8x8 stiffness for unit E. Independent of element size for square elements."""
    g = 1 / np.sqrt(3)
    d = d_matrix(nu)
    ke = np.zeros((8, 8))
    for xi in (-g, g):
        for eta in (-g, g):
            b = b_matrix(xi, eta, 2.0)      # h=2 gives a unit Jacobian
            ke += b.T @ d @ b
    return ke * thickness


class Grid:
    """Active elements of a regular grid covering a profile."""

    def __init__(self, profile: PartProfile, h: float):
        if h <= 0:
            raise ModelError("Element size must be positive")
        lo, hi = profile.bounds
        nx, ny = (np.ceil((hi - lo) / h - 1e-9)).astype(int)
        if nx * ny > 200_000:
            raise ModelError(f"Grid of {nx}x{ny} is too large; increase the element size")
        if nx < 2 or ny < 2:
            raise ModelError("Element size is too coarse for this part")
        i, j = np.meshgrid(np.arange(nx), np.arange(ny))
        centres = np.stack([lo[0] + (i.ravel() + 0.5) * h, lo[1] + (j.ravel() + 0.5) * h], 1)
        active = profile.contains(centres)
        if not active.any():
            raise ModelError("No elements fall inside the profile")
        ci, cj = i.ravel()[active], j.ravel()[active]
        n0 = cj * (nx + 1) + ci
        conn_full = np.stack([n0, n0 + 1, n0 + nx + 2, n0 + nx + 1], 1)
        used, conn = np.unique(conn_full, return_inverse=True)
        self.conn = conn.reshape(-1, 4)
        self.nodes = np.stack([lo[0] + (used % (nx + 1)) * h, lo[1] + (used // (nx + 1)) * h], 1)
        self.centres = centres[active]
        self.index = np.stack([cj, ci], 1)
        self.shape = (int(ny), int(nx))
        self.origin, self.h, self.profile = lo, float(h), profile
        self.ne, self.nn = len(self.conn), len(self.nodes)
        self._check_connected()
        self._boundary()

    def _check_connected(self):
        """Elements must be joined by a shared face, not only by a corner."""
        faces = np.sort(np.stack([self.conn, np.roll(self.conn, -1, 1)], 2).reshape(-1, 2), 1)
        _, fid = np.unique(faces, axis=0, return_inverse=True)
        owner = np.repeat(np.arange(self.ne), 4)
        inc = sparse.csr_matrix((np.ones(len(owner)), (owner, fid.ravel())))
        ncomp, _ = connected_components(inc @ inc.T, directed=False)
        if ncomp != 1:
            raise ModelError("The part breaks into separate pieces on this grid; use a smaller element size")

    def _boundary(self):
        faces = np.stack([self.conn, np.roll(self.conn, -1, 1)], 2).reshape(-1, 2)
        key = np.sort(faces, 1)
        _, first, count = np.unique(key, axis=0, return_index=True, return_counts=True)
        self.bfaces = faces[first[count == 1]]
        mid = self.nodes[self.bfaces].mean(1)
        dist = np.stack([e.distance(mid) for e in self.profile.edges])
        self.bface_edge = np.array([e.id for e in self.profile.edges])[dist.argmin(0)]
        # faces farther than one element from every edge would be a mapping bug
        self.bface_dist = dist.min(0)

    def faces_of(self, edge_ids) -> np.ndarray:
        known = {e.id for e in self.profile.edges}
        unknown = set(edge_ids) - known
        if unknown:
            raise ModelError(f"Unknown edge id(s): {sorted(unknown)}")
        faces = self.bfaces[np.isin(self.bface_edge, list(edge_ids))]
        if len(faces) == 0:
            raise ModelError(f"Edges {list(edge_ids)} have no mesh faces; use a smaller element size")
        return faces


class Model:
    def __init__(self, grid: Grid, nu: float, thickness: float, support_edges, loads):
        self.grid, self.nu, self.thickness = grid, nu, thickness
        self.ke = element_stiffness(nu, thickness)
        self.edof = np.stack([2 * grid.conn, 2 * grid.conn + 1], 2).reshape(grid.ne, 8)
        self.ndof = 2 * grid.nn
        self.support_edges = list(support_edges)
        self.load_edges = [e for l in loads for e in l["edges"]]
        if not self.support_edges:
            raise ModelError("Select at least one support")
        if not loads:
            raise ModelError("Define at least one load")
        if set(self.support_edges) & set(self.load_edges):
            raise ModelError("An edge cannot be both a support and a load")

        sup_nodes = np.unique(grid.faces_of(self.support_edges))
        self.fixed = np.sort(np.concatenate([2 * sup_nodes, 2 * sup_nodes + 1]))
        self.free = np.setdiff1d(np.arange(self.ndof), self.fixed)
        self._check_rigid_body(sup_nodes)

        self.F = np.zeros(self.ndof)
        for load in loads:
            force = np.asarray(load["force"], float)
            if force.shape != (2,) or not np.isfinite(force).all() or not np.any(force):
                raise ModelError("Each load needs a finite, non-zero in-plane force [Fx, Fy]")
            faces = grid.faces_of(load["edges"])
            share = 0.5 / len(faces)          # equal-length faces, total force preserved
            for c in range(2):
                np.add.at(self.F, 2 * faces.ravel() + c, force[c] * share)

        dofs = self.edof
        self._i = np.repeat(dofs, 8, axis=1).ravel()
        self._j = np.tile(dofs, (1, 8)).ravel()

    def _check_rigid_body(self, nodes):
        p = self.grid.nodes[nodes] - self.grid.nodes.mean(0)
        r = np.zeros((2 * len(nodes), 3))
        r[0::2, 0], r[1::2, 1] = 1, 1
        r[0::2, 2], r[1::2, 2] = -p[:, 1], p[:, 0]
        if np.linalg.matrix_rank(r) < 3:
            raise ModelError("Supports do not prevent rigid-body motion")

    def stiffness(self, Ee: np.ndarray):
        data = (self.ke.ravel()[None, :] * Ee[:, None]).ravel()
        return sparse.csc_matrix((data, (self._i, self._j)), shape=(self.ndof, self.ndof))

    def solve(self, Ee: np.ndarray, with_residual: bool = False):
        """Ee: Young's modulus per element. Returns U (and relative residual)."""
        k = self.stiffness(Ee)[self.free][:, self.free].tocsc()
        f = self.F[self.free]
        lu = splu(k, permc_spec="MMD_AT_PLUS_A", diag_pivot_thresh=0.0,
                  options={"SymmetricMode": True})
        u = lu.solve(f)
        U = np.zeros(self.ndof)
        U[self.free] = u
        if not with_residual:
            return U
        return U, float(np.linalg.norm(k @ u - f) / np.linalg.norm(f))

    def reactions(self, Ee, U) -> np.ndarray:
        """Total support reaction [Rx, Ry]."""
        r = self.stiffness(Ee) @ U - self.F
        return np.array([r[self.fixed[self.fixed % 2 == c]].sum() for c in (0, 1)])

    def unit_energy(self, U) -> np.ndarray:
        """u_e^T k0 u_e per element (k0 at unit modulus)."""
        ue = U[self.edof]
        return np.einsum("ei,ij,ej->e", ue, self.ke, ue)

    def strain_stress(self, U, Ee):
        """Centroid strain (ne,3), stress (ne,3) and von Mises (ne,)."""
        b = b_matrix(0.0, 0.0, self.grid.h)
        eps = U[self.edof] @ b.T
        sig = (eps @ d_matrix(self.nu)) * Ee[:, None]
        sx, sy, t = sig.T
        return eps, sig, np.sqrt(sx ** 2 - sx * sy + sy ** 2 + 3 * t ** 2)

    def near_bc(self, radius: float) -> np.ndarray:
        """Elements within `radius` of any support or load edge."""
        ids = set(self.support_edges) | set(self.load_edges)
        d = np.min([e.distance(self.grid.centres) for e in self.grid.profile.edges if e.id in ids], axis=0)
        return d < radius
