"""Synthetic 2D problem families for the warm-start experiment (1 grid cell = 1 mm).

TRAIN_FAMILIES are used for training; UNSEEN_FAMILIES are never trained on.
"""
import numpy as np

from engine.profile import Edge, PartProfile

RMIN = 3.0


def _circle(cx, cy, r):
    a = np.linspace(0, 2 * np.pi, 49)
    return np.stack([cx + r * np.cos(a), cy + r * np.sin(a)], 1)


def _profile(outer, holes=()):
    """Outer polygon: each segment is an edge, ids 0..n-1. Holes are circles, ids n.."""
    outer = np.array(outer, float)
    edges = [Edge(i, "line", np.array([outer[i], outer[(i + 1) % len(outer)]]), 0)
             for i in range(len(outer))]
    loops = [outer]
    for k, (cx, cy, r) in enumerate(holes):
        pts = _circle(cx, cy, r)
        edges.append(Edge(len(edges), "circle", pts, k + 1, (cx, cy), r))
        loops.append(pts[:-1])
    return PartProfile(loops, edges, 1.0)


def _force(rng, lo=-40, hi=40):
    """Unit force pointing mostly downwards."""
    a = np.radians(-90 + rng.uniform(lo, hi))
    return [float(np.cos(a)), float(np.sin(a))]


def cantilever(rng):
    w, h = int(rng.integers(64, 129)), int(rng.integers(32, 65))
    tab = int(rng.integers(6, 12))
    y = int(rng.integers(0, h - tab + 1))
    outer = [(0, 0), (w, 0), (w, y), (w, y + tab), (w, h), (0, h)]
    outer = [p for i, p in enumerate(outer) if p != outer[i - 1]]
    p = _profile(outer)
    load = [e.id for e in p.edges if np.allclose(e.points[:, 0], w) and
            abs(e.points[:, 1].min() - y) < 1e-6 and abs(e.points[:, 1].max() - y - tab) < 1e-6]
    return p, [len(p.edges) - 1], [{"edges": load, "force": _force(rng)}]


def bridge(rng):
    w, h = int(rng.integers(72, 129)), int(rng.integers(32, 65))
    foot, pad = 8, 10
    x = int(rng.integers(20, w - 20 - pad))
    p = _profile([(0, 0), (foot, 0), (w - foot, 0), (w, 0), (w, h), (x + pad, h), (x, h), (0, h)])
    return p, [0, 2], [{"edges": [5], "force": _force(rng, -25, 25)}]


def hole_bracket(rng):
    w, h = int(rng.integers(72, 129)), int(rng.integers(40, 65))
    tab = int(rng.integers(6, 12))
    y = int(rng.integers(0, h - tab + 1))
    r = float(rng.uniform(3, 5))
    m = int(rng.integers(8, 12))
    outer = [(0, 0), (w, 0), (w, y), (w, y + tab), (w, h), (0, h)]
    outer = [p for i, p in enumerate(outer) if p != outer[i - 1]]
    p = _profile(outer, [(m, m, r), (m, h - m, r)])
    load = [e.id for e in p.edges if e.kind == "line" and np.allclose(e.points[:, 0], w) and
            abs(e.points[:, 1].min() - y) < 1e-6 and abs(e.points[:, 1].max() - y - tab) < 1e-6]
    circles = [e.id for e in p.edges if e.kind == "circle"]
    return p, circles, [{"edges": load, "force": _force(rng)}]


def l_bracket(rng):
    w, h = int(rng.integers(72, 113)), int(rng.integers(48, 65))
    leg_w, leg_h = int(w * rng.uniform(0.35, 0.5)), int(h * rng.uniform(0.4, 0.55))
    tab = 8
    p = _profile([(0, 0), (w, 0), (w, leg_h - tab), (w, leg_h), (leg_w, leg_h), (leg_w, h), (0, h)])
    return p, [5], [{"edges": [2], "force": _force(rng, -20, 20)}]


def link(rng):
    length, h = int(rng.integers(80, 113)), int(rng.integers(36, 61))
    r_out, r_in = h / 2, float(rng.uniform(0.18, 0.28)) * h
    a = np.linspace(-np.pi / 2, np.pi / 2, 25)
    right = np.stack([length - r_out + r_out * np.cos(a), r_out + r_out * np.sin(a)], 1)
    left = np.stack([r_out - r_out * np.cos(a), r_out - r_out * np.sin(a)], 1)
    outer = np.vstack([right, left])
    holes = [(r_out, r_out, r_in), (length - r_out, r_out, r_in)]
    p = _profile(outer, holes)
    ids = [e.id for e in p.edges if e.kind == "circle"]
    return p, [ids[0]], [{"edges": [ids[1]], "force": _force(rng)}]


TRAIN_FAMILIES = {"cantilever": cantilever, "bridge": bridge, "hole_bracket": hole_bracket}
UNSEEN_FAMILIES = {"l_bracket": l_bracket, "link": link}
FAMILIES = {**TRAIN_FAMILIES, **UNSEEN_FAMILIES}
