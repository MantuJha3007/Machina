import numpy as np
import pytest
from scipy.sparse.linalg import spsolve

from benchmarks.run import beam_theory
from engine.fea import Grid, Model, ModelError, element_stiffness
from helpers import cantilever_model, rectangle

E = 68900.0


def test_element_stiffness_has_exactly_three_rigid_body_modes():
    w = np.linalg.eigvalsh(element_stiffness(0.3))
    assert np.sum(np.abs(w) < 1e-12) == 3 and w.min() > -1e-12


def test_patch_constant_strain_is_exact():
    grid, model = cantilever_model(8, 6, 1.0)
    x, y = grid.nodes.T
    exact = np.stack([1e-3 * x + 2e-4 * y, 5e-4 * x - 7e-4 * y], 1).ravel()
    boundary = np.unique(grid.bfaces)
    fixed = np.sort(np.concatenate([2 * boundary, 2 * boundary + 1]))
    free = np.setdiff1d(np.arange(model.ndof), fixed)
    k = model.stiffness(np.full(grid.ne, E)).tocsr()
    u = exact.copy()
    u[free] = spsolve(k[free][:, free].tocsc(), -k[free][:, fixed] @ exact[fixed])
    assert np.abs(u - exact).max() < 1e-8 * np.abs(exact).max()


def test_reactions_balance_applied_load_and_residual_is_small():
    grid, model = cantilever_model(40, 10, 1.0)
    Ee = np.full(grid.ne, E)
    U, residual = model.solve(Ee, with_residual=True)
    assert residual < 1e-8
    assert model.F[1::2].sum() == pytest.approx(-100.0)
    assert model.reactions(Ee, U) == pytest.approx([0.0, 100.0], abs=1e-6)


def _tip(size):
    grid, model = cantilever_model(200, 20, size)
    U = model.solve(np.full(grid.ne, E))
    return np.abs(U[1::2]).max()


def test_cantilever_matches_timoshenko_and_converges_with_mesh():
    d = [_tip(s) for s in (2.0, 1.0, 0.5)]
    assert d[2] == pytest.approx(beam_theory(), rel=0.02)
    assert abs(d[2] - d[1]) / d[2] < 0.02
    assert abs(d[2] - d[1]) < abs(d[1] - d[0])


def test_matches_scikit_fem_with_heterogeneous_material():
    """Independent assembly library, random stiffness per element."""
    skfem = pytest.importorskip("skfem")
    from skfem.helpers import ddot, sym_grad, trace

    grid, model = cantilever_model(12, 6, 1.0, t=1.0)
    rng = np.random.default_rng(1)
    Ee = rng.uniform(1e3, 7e4, grid.ne)
    U = model.solve(Ee)

    mesh = skfem.MeshQuad(grid.nodes.T.copy(), grid.conn.T.copy())
    basis = skfem.Basis(mesh, skfem.ElementVector(skfem.ElementQuad1()), intorder=3)
    nu = model.nu

    @skfem.BilinearForm
    def stiffness(u, v, w):
        eu, ev = sym_grad(u), sym_grad(v)
        return w.E / (1 - nu ** 2) * ((1 - nu) * ddot(eu, ev) + nu * trace(eu) * trace(ev))

    field = np.repeat(Ee[:, None], basis.X.shape[1], axis=1)
    k = stiffness.assemble(basis, E=field)
    dofs = basis.nodal_dofs                      # (2, nnodes) -> same node order as ours
    perm = np.empty(model.ndof, int)
    perm[0::2], perm[1::2] = dofs[0], dofs[1]
    k = k.tocsr()[perm][:, perm]
    ref = np.zeros(model.ndof)
    ref[model.free] = spsolve(k[model.free][:, model.free].tocsc(), model.F[model.free])
    assert np.abs(U - ref).max() < 1e-8 * np.abs(ref).max()


@pytest.mark.parametrize("supports, loads, message", [
    ([], [{"edges": [1], "force": [0, -1]}], "support"),
    ([3], [], "load"),
    ([3], [{"edges": [3], "force": [0, -1]}], "both"),
    ([3], [{"edges": [1], "force": [0, 0]}], "non-zero"),
    ([3], [{"edges": [9], "force": [0, -1]}], "Unknown edge"),
])
def test_bad_boundary_conditions_are_rejected(supports, loads, message):
    grid = Grid(rectangle(10, 5), 1.0)
    with pytest.raises(ModelError, match=message):
        Model(grid, 0.3, 1.0, supports, loads)


def test_disconnected_and_oversized_grids_are_rejected():
    with pytest.raises(ModelError, match="too large"):
        Grid(rectangle(1000, 1000), 1.0)
    with pytest.raises(ModelError, match="coarse"):
        Grid(rectangle(10, 5), 8.0)
