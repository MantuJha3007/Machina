import numpy as np
import pytest

from engine.fea import Grid, Model
from engine.topopt import TOL, Cancelled, Simp, filter_matrix
from helpers import cantilever_model, rectangle

E = 68900.0


@pytest.mark.parametrize("beta, robust, padding", [(1, False, False), (4, True, True), (0, False, False)])
def test_sensitivities_match_finite_differences(beta, robust, padding):
    grid, model = cantilever_model(12, 8, 1.0)
    simp = Simp(model, E, 2.0, robust=robust, boundary_padding=padding)
    rng = np.random.default_rng(0)
    x = rng.uniform(0.3, 0.8, grid.ne)
    _c, dc, _r, _u = simp.evaluate(x, 3.0, beta)
    for i in rng.choice(grid.ne, 12, replace=False):
        step = np.zeros(grid.ne)
        step[i] = 1e-6
        fd = (simp.evaluate(x + step, 3.0, beta)[0] - simp.evaluate(x - step, 3.0, beta)[0]) / 2e-6
        assert dc[i] == pytest.approx(fd, rel=1e-4)


def test_filter_preserves_a_constant_field():
    grid = Grid(rectangle(10, 6), 1.0)
    h = filter_matrix(grid.centres, 2.5)
    assert h @ np.ones(grid.ne) == pytest.approx(np.ones(grid.ne))


def test_volume_constraint_convergence_and_reproducibility():
    grid, model = cantilever_model(40, 20, 1.0)
    runs = [Simp(model, E, 2.0, robust=True).run(0.5) for _ in range(2)]
    r = runs[0]
    assert r["converged"] and r["iterations"] <= 300
    assert r["history"][-1]["change"] < TOL
    assert r["volume"] == pytest.approx(0.5, abs=0.005)
    assert np.abs(runs[0]["rho"] - runs[1]["rho"]).max() < 1e-6


def test_mbb_beam_matches_published_88_line_result():
    """MBB half-beam 60x20, vf 0.5, p 3, rmin 1.5, density filter.
    Published re-implementations of Andreassen et al. (2011) report c = 218.8."""
    grid = Grid(rectangle(60, 20), 1.0)
    model = Model(grid, 0.3, 1.0, [3], [{"edges": [1], "force": [0, -1]}])
    x, y = grid.nodes.T
    fixed = np.concatenate([2 * np.where(x == 0)[0], 2 * np.where((x == 60) & (y == 0))[0] + 1])
    model.fixed = np.sort(fixed)
    model.free = np.setdiff1d(np.arange(model.ndof), model.fixed)
    model.F = np.zeros(model.ndof)
    model.F[2 * np.where((x == 0) & (y == 20))[0][0] + 1] = -1.0
    r = Simp(model, 1.0, 1.5).run(0.5, schedule=[(3.0, 0, 300, 0.2)])
    assert r["compliance"] == pytest.approx(218.8, rel=0.02)


def test_cancel_and_infeasible_volume():
    grid, model = cantilever_model(20, 10, 1.0)
    with pytest.raises(Cancelled):
        Simp(model, E, 2.0).run(0.5, callback=lambda entry, rho: False)
    solid = np.zeros(grid.ne, bool)
    solid[:150] = True
    with pytest.raises(ValueError, match="keep-solid"):
        Simp(model, E, 2.0, solid=solid).run(0.5)
