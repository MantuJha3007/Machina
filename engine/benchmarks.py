"""Built-in benchmark parts, generated as real CAD solids, with default setups.

Edge ids are found by geometric query, never hard-coded, so they survive kernel changes.
"""
import numpy as np
from build123d import BuildSketch, Circle, Locations, Mode, Polyline, Rectangle, extrude, make_face, BuildLine

from .geometry import extract_profile


def _polygon(points):
    with BuildSketch() as sk:
        with BuildLine():
            Polyline(*points, close=True)
        make_face()
    return sk


def cantilever():
    """200 x 20 x 10 mm beam, used to check the solver against beam theory."""
    sk = _polygon([(0, 0), (200, 0), (200, 20), (0, 20)])
    return extrude(sk.sketch, 10).solids()[0]


def bracket():
    """150 x 100 x 6 mm wall bracket: two 9 mm bolt holes, 5 x 20 mm load tab on the right."""
    sk = _polygon([(0, 0), (150, 0), (150, 40), (155, 40), (155, 60), (150, 60), (150, 100), (0, 100)])
    face = sk.sketch
    with BuildSketch() as holes:
        with Locations((12, 15), (12, 85)):
            Circle(4.5)
    return extrude(face - holes.sketch, 6).solids()[0]


def robot_link():
    """180 x 60 x 8 mm arm link with two hub holes."""
    with BuildSketch() as sk:
        Rectangle(120, 60)
        with Locations((-60, 0), (60, 0)):
            Circle(30)
        with Locations((-60, 0), (60, 0)):
            Circle(11, mode=Mode.SUBTRACT)
    return extrude(sk.sketch, 8).solids()[0]


def find_edges(profile, kind=None, center=None, on_u=None, v_range=None):
    ids = []
    for e in profile.edges:
        if kind and e.kind != kind:
            continue
        if center is not None and (e.center is None or np.hypot(e.center[0] - center[0],
                                                               e.center[1] - center[1]) > 0.1):
            continue
        if on_u is not None and np.abs(e.points[:, 0] - on_u).max() > 1e-3:
            continue
        if v_range is not None and (e.points[:, 1].min() < v_range[0] - 1e-3 or
                                    e.points[:, 1].max() > v_range[1] + 1e-3):
            continue
        ids.append(e.id)
    if not ids:
        raise LookupError("No edge matches the query")
    return ids


def _base(**kw):
    setup = {"material": "al6061t6", "volume_fraction": 0.4, "max_displacement_mm": 0.2,
             "safety_factor": 2.0, "min_wall_mm": 5.0, "tool_diameter_mm": 3.0,
             "min_radius_mm": 1.5, "element_size_mm": 1.0, "keep_solid": [], "keep_void": []}
    setup.update(kw)
    return setup


def default_setup(name: str, profile) -> dict:
    if name == "cantilever":
        return _base(supports=find_edges(profile, on_u=0.0),
                     loads=[{"edges": find_edges(profile, on_u=200.0), "force": [0.0, -100.0]}],
                     volume_fraction=0.5, max_displacement_mm=1.5, min_wall_mm=4.0, element_size_mm=0.5)
    if name == "bracket":
        holes = find_edges(profile, center=(12, 15)) + find_edges(profile, center=(12, 85))
        return _base(supports=holes,
                     loads=[{"edges": find_edges(profile, on_u=155.0),
                             "force": [0.0, -2000.0]}])
    if name == "robot_link":
        lo, hi = profile.bounds
        mid = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2
        return _base(supports=find_edges(profile, center=(mid[0] - 60, mid[1])),
                     loads=[{"edges": find_edges(profile, center=(mid[0] + 60, mid[1])),
                             "force": [0.0, -800.0]}],
                     volume_fraction=0.55)
    raise KeyError(name)


BENCHMARKS = {"cantilever": cantilever, "bracket": bracket, "robot_link": robot_link}


def build(name: str):
    solid = BENCHMARKS[name]()
    profile = extract_profile(solid)
    return solid, profile, default_setup(name, profile)
