"""Failure cases must end with a clear reason, never with a made-up result. Plus the search mode."""
import json

import build123d as bd
import pytest

from engine import benchmarks, pipeline, verify
from engine.fea import ModelError
from engine.topopt import Cancelled
from tests.helpers import rectangle


def small_job():
    solid = bd.extrude(bd.Rectangle(40, 20, align=bd.Align.MIN), 5)
    from engine.geometry import extract_profile
    edges = extract_profile(solid).edges
    left = next(e.id for e in edges if abs(e.points[:, 0].max()) < 1e-6)
    right = next(e.id for e in edges if abs(e.points[:, 0].min() - 40) < 1e-6)
    setup = {"material": "al6061t6", "supports": [left], "loads": [{"edges": [right], "force": [0, -200]}],
             "volume_fraction": 0.6, "max_displacement_mm": 1.0, "safety_factor": 2.0,
             "min_wall_mm": 2.0, "tool_diameter_mm": 2.0, "min_radius_mm": 0.5, "element_size_mm": 1.0}
    return solid, setup


def test_missing_calculix_is_an_error_not_a_result(tmp_path, monkeypatch):
    monkeypatch.delenv("LWD_CCX", raising=False)
    monkeypatch.setattr(verify.shutil, "which", lambda name: None)
    solid, setup = small_job()
    with pytest.raises(verify.VerificationError, match="CalculiX is unavailable"):
        pipeline.run(solid, setup, tmp_path)
    assert not (tmp_path / "result.json").exists()


def test_broken_solver_output_is_rejected(monkeypatch):
    monkeypatch.setenv("LWD_CCX_IMAGE_UNUSED", "1")
    monkeypatch.setattr(verify, "CCX_IMAGE", "lwd-image-that-does-not-exist")
    monkeypatch.delenv("LWD_CCX", raising=False)
    with pytest.raises(verify.VerificationError):
        verify.run_ccx("*NODE\n1,0,0,0\n")


def test_zero_load_is_rejected(tmp_path):
    solid, setup = small_job()
    setup["loads"][0]["force"] = [0, 0]
    with pytest.raises(ModelError):
        pipeline.run(solid, setup, tmp_path)


def test_keep_empty_over_the_support_is_rejected(tmp_path):
    grid_profile = rectangle(40, 20, 5)
    _solid, setup = small_job()
    setup.update({"supports": [3], "loads": [{"edges": [1], "force": [0, -10]}],
                  "keep_void": [{"type": "rect", "u0": 0, "u1": 5, "v0": 0, "v1": 20}]})
    grid, model, _mat = pipeline.build_model(grid_profile, setup)
    with pytest.raises(ModelError, match="overlaps"):
        pipeline.keep_regions(grid, model, setup)


@pytest.mark.ccx
def test_cancel_during_optimization(tmp_path):
    solid, setup = small_job()
    with pytest.raises(Cancelled):
        pipeline.run(solid, setup, tmp_path, progress=lambda stage, data=None: not (stage == "optimize" and data))
    assert not (tmp_path / "result.json").exists()


@pytest.mark.ccx
def test_unreachable_limit_is_reported_as_failed(tmp_path):
    solid, setup = small_job()
    setup["max_displacement_mm"] = 1e-4
    result = pipeline.run(solid, setup, tmp_path)
    assert result["status"]["label"] == "Checks failed"
    assert "Maximum displacement" in result["status"]["failed"]


@pytest.mark.ccx
def test_lightest_design_search_returns_the_lightest_passing_trial(tmp_path):
    solid, setup = small_job()
    result = pipeline.run_search(solid, setup, tmp_path, trials=3)
    trials = result["search"]["trials"]
    assert len(trials) == 3 and result["search"]["found_passing_design"]
    passing = [t["mass_g"] for t in trials if t["passed"]]
    assert result["optimized"]["verified"]["mass_kg"] * 1000 == pytest.approx(min(passing))
    assert not result["status"]["failed"]
    assert (tmp_path / "optimized.step").is_file()
    assert json.loads((tmp_path / "result.json").read_text())["mode"] == "search"
    assert not list(tmp_path.glob("trial*"))
