"""STEP import of prismatic parts (Open CASCADE through build123d)."""
from pathlib import Path

import numpy as np
from build123d import GeomType, Vector, export_step, export_stl, import_step

from .profile import Edge, PartProfile

MAX_STEP_BYTES = 20 * 1024 * 1024


class GeometryError(ValueError):
    """The file is not a supported constant-thickness part."""


def _canonical(n: np.ndarray) -> np.ndarray:
    n = n / np.linalg.norm(n)
    k = int(np.argmax(np.abs(n)))
    return n if n[k] > 0 else -n


def load_solid(path) -> object:
    path = Path(path)
    if not path.is_file():
        raise GeometryError("File not found")
    if path.stat().st_size > MAX_STEP_BYTES:
        raise GeometryError("STEP file is larger than 20 MB")
    if b"ISO-10303-21" not in path.read_bytes()[:200]:
        raise GeometryError("Not a STEP file")
    try:
        shape = import_step(str(path))
        solids = shape.solids()
    except Exception as exc:  # the CAD kernel raises many types
        raise GeometryError(f"The CAD kernel could not read this file: {exc}") from exc
    if len(solids) != 1:
        raise GeometryError(f"Expected exactly one solid, found {len(solids)}")
    solid = solids[0]
    if not solid.is_valid:
        raise GeometryError("The solid is not valid (open or self-intersecting faces)")
    return solid


def _side_face_ok(face, n) -> bool:
    for a in (0.1, 0.37, 0.63, 0.9):
        for b in (0.2, 0.8):
            nf = np.array(tuple(face.normal_at(a, b)))
            if abs(float(nf @ n)) > 1e-4:
                return False
    return True


def find_prism(solid):
    """Return (axis W, bottom cap face, thickness) or raise."""
    faces = list(solid.faces())
    planar = [f for f in faces if f.geom_type == GeomType.PLANE]
    axes = []
    for f in sorted(planar, key=lambda f: -f.area):
        n = _canonical(np.array(tuple(f.normal_at())))
        if not any(abs(float(n @ m)) > 0.999999 for m in axes):
            axes.append(n)
    found = []
    for n in axes:
        caps = [f for f in planar if abs(float(np.array(tuple(f.normal_at())) @ n)) > 0.999999]
        if len(caps) != 2:
            continue
        if not all(_side_face_ok(f, n) for f in faces if f not in caps):
            continue
        offs = [float(np.array(tuple(f.center())) @ n) for f in caps]
        t = abs(offs[1] - offs[0])
        a0, a1 = caps[0].area, caps[1].area
        if t <= 0 or abs(a0 - a1) > 1e-4 * a0 or abs(solid.volume - a0 * t) > 1e-3 * solid.volume:
            continue
        found.append((n, caps[int(np.argmin(offs))], float(t)))
    if not found:
        raise GeometryError("Not a constant-thickness part: it needs two identical flat faces "
                            "joined by walls perpendicular to them")
    # A box qualifies on all three axes: take the thinnest direction as thickness.
    return min(found, key=lambda c: c[2])


def _chain(wire):
    """Edges of a wire ordered head to tail, each with a flag to reverse it."""
    edges = list(wire.edges())
    ends = [(np.array(tuple(e.position_at(0))), np.array(tuple(e.position_at(1)))) for e in edges]
    out, used = [(0, False)], {0}
    head = ends[0][1]
    while len(used) < len(edges):
        best = min(((np.linalg.norm(ends[i][k] - head), i, k) for i in range(len(edges))
                    if i not in used for k in (0, 1)), key=lambda c: c[0])
        _, i, k = best
        used.add(i)
        out.append((i, k == 1))
        head = ends[i][1 - k]
    return [(edges[i], rev) for i, rev in out]


def extract_profile(solid) -> PartProfile:
    n, cap, thickness = find_prism(solid)
    W = n
    ref = np.array([1.0, 0, 0]) if abs(W[0]) < 0.9 else np.array([0, 1.0, 0])
    U = ref - (ref @ W) * W
    U /= np.linalg.norm(U)
    V = np.cross(W, U)
    pts0 = np.array(tuple(cap.center()))
    origin = W * float(pts0 @ W)       # plane of the bottom cap, global XY kept where possible

    def to_uv(p):
        d = np.array(tuple(p)) - origin
        return [float(d @ U), float(d @ V)]

    outer = cap.outer_wire()
    inners = [w for w in cap.inner_wires()]
    loops, edges = [], []
    for li, wire in enumerate([outer] + inners):
        loop_pts = []
        for e, rev in _chain(wire):
            if e.geom_type == GeomType.LINE:
                ts, kind = np.array([0.0, 1.0]), "line"
            else:
                closed = (e.position_at(0) - e.position_at(1)).length < 1e-6
                kind = "circle" if (e.geom_type == GeomType.CIRCLE and closed) else (
                    "arc" if e.geom_type == GeomType.CIRCLE else "curve")
                ts = np.linspace(0, 1, int(np.clip(e.length / 0.5, 24, 720)) + 1)
            if rev:
                ts = ts[::-1]
            pts = np.array([to_uv(e.position_at(float(t))) for t in ts])
            center = radius = None
            if kind == "circle":
                center, radius = tuple(to_uv(Vector(e.arc_center))), float(e.radius)
            edges.append(Edge(len(edges), kind, pts, li, center, radius))
            loop_pts.append(pts[:-1])
        loops.append(np.vstack(loop_pts))
    frame = {"origin": origin.tolist(), "U": U.tolist(), "V": V.tolist(), "W": W.tolist()}
    return PartProfile(loops, edges, thickness, frame)


def load_step(path) -> tuple:
    """Return (solid, profile)."""
    solid = load_solid(path)
    return solid, extract_profile(solid)


def write_step(shape, path):
    if not export_step(shape, str(path)):
        raise GeometryError("STEP export failed")


def write_stl(shape, path):
    export_stl(shape, str(path), tolerance=0.05, angular_tolerance=0.2)
