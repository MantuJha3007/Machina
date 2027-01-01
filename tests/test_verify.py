"""Needs CalculiX. Analytical checks of the independent solver chain."""
import inspect

import numpy as np
import pytest
from build123d import Box

from engine import benchmarks, pipeline, verify
from engine.geometry import extract_profile

pytestmark = pytest.mark.ccx
STEEL = {"E": 210000.0, "nu": 0.0, "density": 7850.0, "yield": 235.0}


def test_uniaxial_bar_matches_exact_solution():
    """nu = 0 makes a clamped bar in tension exact: u = FL/AE, stress = F/A."""
    profile = extract_profile(Box(100, 20, 5).solids()[0])
    left = [e.id for e in profile.edges if np.ptp(e.points[:, 0]) < 1e-9 and e.points[0, 0] == profile.bounds[0][0]]
    right = [e.id for e in profile.edges if np.ptp(e.points[:, 0]) < 1e-9 and e.points[0, 0] == profile.bounds[1][0]]
    setup = {"supports": left, "loads": [{"edges": right, "force": [5000.0, 0.0]}], "min_wall_mm": 5.0}
    r = verify.analyse(Box(100, 20, 5).solids()[0], profile, setup, STEEL, maxh=4.0)
    assert r["max_displacement"] == pytest.approx(5000 * 100 / (100 * 210000), rel=1e-3)
    assert r["max_von_mises_peak"] == pytest.approx(50.0, rel=1e-2)
    assert r["reaction_error"] < 1e-6


def test_2d_solver_agrees_with_calculix_on_solid_bracket():
    solid, profile, setup = benchmarks.build("bracket")
    grid, model, mat = pipeline.build_model(profile, setup)
    two_d, _u, _vm = pipeline.baseline_2d(grid, model, mat)
    three_d = verify.analyse(solid, profile, setup, mat, maxh=3.0)
    assert two_d["max_displacement"] == pytest.approx(three_d["max_displacement"], rel=0.05)
    assert two_d["compliance"] == pytest.approx(three_d["compliance"], rel=0.05)
    assert three_d["reaction_error"] < 1e-6


def test_verifier_does_not_use_the_optimiser_solver():
    src = inspect.getsource(verify)
    assert "from .fea" not in src and "from .topopt" not in src


def test_full_pipeline_on_bracket(tmp_path):
    solid, _profile, setup = benchmarks.build("bracket")
    stages = []
    r = pipeline.run(solid, setup, tmp_path, lambda s, d=None: stages.append(s) or True)
    assert r["status"] == {"label": "Independently verified", "failed": []}
    assert r["mass_saving"] > 0.5
    assert r["optimized"]["verified"]["max_displacement"] < r["thinned_plate"]["verified"]["max_displacement"]
    assert {"mesh", "baseline", "optimize", "rebuild", "verify", "checks"} <= set(stages)
    from engine.geometry import load_step
    again, _ = load_step(tmp_path / "optimized.step")
    assert again.volume == pytest.approx(r["rebuild"]["volume"], rel=1e-3)
