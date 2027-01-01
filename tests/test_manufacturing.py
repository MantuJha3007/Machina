import numpy as np

from engine.manufacturing import check
from engine.profile import PartProfile

SETUP = {"min_wall_mm": 5.0, "tool_diameter_mm": 3.0, "min_radius_mm": 1.5}


def poly(*loops):
    return PartProfile([np.array(l, float) for l in loops], [], 5.0)


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def status(results):
    return {r["name"]: r["status"] for r in results}


def test_plain_plate_passes():
    s = status(check(poly(rect(0, 0, 50, 30)), SETUP))
    assert "fail" not in s.values()
    assert s["Buckling"] == "not checked"


def test_thin_wall_is_found():
    s = status(check(poly(rect(0, 0, 50, 30), rect(2, 2, 48, 28)), SETUP))
    assert s["Minimum wall width"] == "fail"


def test_narrow_slot_is_found():
    s = status(check(poly(rect(0, 0, 50, 30), rect(10, 14, 40, 16)), SETUP))
    assert s["Slot and opening width (tool or kerf)"] == "fail"


def test_sharp_inside_corner_new_versus_inherited():
    part = poly(rect(0, 0, 50, 30), rect(15, 10, 35, 20))
    assert status(check(part, SETUP))["Inside corner radius (new cuts)"] == "fail"
    same = status(check(part, SETUP, original=part))
    assert same["Inside corner radius (new cuts)"] == "pass"
    assert same["Inside corner radius (input CAD)"] == "warning"


def test_disconnected_result_fails():
    s = status(check(poly(rect(0, 0, 50, 30)), SETUP, pieces=2))
    assert s["Single connected piece"] == "fail"
