import numpy as np
import pytest
from build123d import Box, Cone, Pos, Rot, Sphere

from engine import benchmarks
from engine.fea import Grid
from engine.geometry import GeometryError, extract_profile, load_step, write_step
from engine.rebuild import rebuild


@pytest.mark.parametrize("name", list(benchmarks.BENCHMARKS))
def test_step_round_trip(tmp_path, name):
    solid, profile, _ = benchmarks.build(name)
    write_step(solid, tmp_path / "p.step")
    again, prof2 = load_step(tmp_path / "p.step")
    assert again.volume == pytest.approx(solid.volume, rel=1e-3)
    assert prof2.thickness == pytest.approx(profile.thickness)
    assert len(prof2.edges) == len(profile.edges)
    assert profile.area() * profile.thickness == pytest.approx(solid.volume, rel=2e-3)


def test_rotated_and_moved_part_is_still_recognised():
    solid, profile, _ = benchmarks.build("bracket")
    moved = Pos(10, -5, 7) * Rot(35, 20, 50) * solid
    p = extract_profile(moved)
    assert p.thickness == pytest.approx(6.0)
    assert p.area() == pytest.approx(profile.area(), rel=1e-3)


@pytest.mark.parametrize("shape, message", [
    (Sphere(10), "constant-thickness"),
    (Cone(20, 10, 15), "constant-thickness"),
    (Box(10, 10, 2) + Pos(0, 0, 3) * Box(4, 4, 4), "constant-thickness"),
])
def test_unsupported_shapes_are_rejected(shape, message):
    with pytest.raises(GeometryError, match=message):
        extract_profile(shape)


def test_bad_files_are_rejected(tmp_path):
    (tmp_path / "x.step").write_text("hello")
    with pytest.raises(GeometryError, match="Not a STEP"):
        load_step(tmp_path / "x.step")
    (tmp_path / "y.step").write_text("ISO-10303-21;\nHEADER;\ngarbage")
    with pytest.raises(GeometryError):
        load_step(tmp_path / "y.step")
    with pytest.raises(GeometryError, match="not found"):
        load_step(tmp_path / "none.step")
    write_step(Box(5, 5, 1) + Pos(20, 0, 0) * Box(5, 5, 1), tmp_path / "two.step")
    with pytest.raises(GeometryError, match="exactly one solid"):
        load_step(tmp_path / "two.step")


def test_rebuild_full_density_keeps_original_volume():
    solid, profile, _ = benchmarks.build("bracket")
    grid = Grid(profile, 1.0)
    part, info = rebuild(solid, grid, np.ones(grid.ne))
    assert info["connected"] and part.is_valid
    assert part.volume == pytest.approx(solid.volume, rel=1e-4)


def test_rebuild_cuts_a_void_where_density_is_zero(tmp_path):
    solid, profile, _ = benchmarks.build("bracket")
    grid = Grid(profile, 1.0)
    rho = np.where(np.hypot(*(grid.centres - [75, 50]).T) < 20, 0.0, 1.0)
    part, _info = rebuild(solid, grid, rho, min_hole_mm=3.0)
    assert solid.volume - part.volume == pytest.approx(np.pi * 20 ** 2 * 6, rel=0.03)
    write_step(part, tmp_path / "cut.step")
    assert load_step(tmp_path / "cut.step")[0].volume == pytest.approx(part.volume, rel=1e-3)
