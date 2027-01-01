"""Turn a density field back into a CAD solid.

Method: contour the density at 0.5, smooth and simplify the contour, extrude it,
and intersect with the ORIGINAL solid. Original outer walls and holes therefore
stay exact; only newly cut boundaries are approximated (by short flat facets).
"""
import numpy as np
from build123d import Face, Vector, Wire, extrude
from contourpy import FillType, contour_generator
from scipy.ndimage import distance_transform_edt

from .fea import Grid, ModelError


def density_image(grid: Grid, rho: np.ndarray, pad: int = 3):
    ny, nx = grid.shape
    img = np.full((ny + 2 * pad, nx + 2 * pad), np.nan)
    img[grid.index[:, 0] + pad, grid.index[:, 1] + pad] = rho
    # Extend values outwards so the contour crosses the CAD boundary and is trimmed by it.
    nearest = distance_transform_edt(np.isnan(img), return_distances=False, return_indices=True)
    img = img[tuple(nearest)]
    x = grid.origin[0] + (np.arange(img.shape[1]) - pad + 0.5) * grid.h
    y = grid.origin[1] + (np.arange(img.shape[0]) - pad + 0.5) * grid.h
    return x, y, img


def _smooth(loop, passes=3):
    for _ in range(passes):
        loop = 0.5 * loop + 0.25 * (np.roll(loop, 1, 0) + np.roll(loop, -1, 0))
    return loop


def _simplify(loop, tol):
    """Douglas-Peucker on a closed loop."""
    def dp(a):
        if len(a) < 3:
            return a
        p, q = a[0], a[-1]
        d = q - p
        n = np.linalg.norm(d)
        if n < 1e-12:
            dist = np.linalg.norm(a - p, axis=1)
        else:
            dist = np.abs(d[0] * (a[:, 1] - p[1]) - d[1] * (a[:, 0] - p[0])) / n
        k = int(dist.argmax())
        if dist[k] <= tol:
            return np.array([p, q])
        return np.vstack([dp(a[:k + 1])[:-1], dp(a[k:])])

    k = int(np.linalg.norm(loop - loop[0], axis=1).argmax())
    first = dp(loop[:k + 1])
    second = dp(np.vstack([loop[k:], loop[:1]]))
    return np.vstack([first[:-1], second[:-1]])


def contours(grid: Grid, rho: np.ndarray, level: float = 0.5, tol: float | None = None):
    """List of polygons [outer, hole, hole...] bounding the material."""
    x, y, img = density_image(grid, rho)
    gen = contour_generator(x, y, img, fill_type=FillType.OuterOffset)
    points, offsets = gen.filled(level, 2.0)
    tol = tol if tol is not None else 0.2 * grid.h
    polys = []
    for pts, off in zip(points, offsets):
        loops = []
        for a, b in zip(off[:-1], off[1:]):
            loop = pts[a:b]
            if np.allclose(loop[0], loop[-1]):
                loop = loop[:-1]
            if len(loop) < 6:
                continue
            loop = _simplify(_smooth(np.array(loop)), tol)
            if len(loop) >= 3:
                loops.append(loop)
        if loops:
            polys.append(loops)
    return polys


def _area(loop):
    x, y = loop[:, 0], loop[:, 1]
    return 0.5 * abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1)))


def rebuild(solid, grid: Grid, rho: np.ndarray, min_hole_mm: float = 0.0):
    """Return (rebuilt solid, info). Raises ModelError if nothing valid results."""
    profile = grid.profile
    fr = profile.frame
    o, U, V, W = (np.array(fr[k], float) for k in ("origin", "U", "V", "W"))
    t = profile.thickness

    def wire(loop):
        pts = [Vector(*(o + u * U + v * V - 0.5 * W)) for u, v in loop]
        return Wire.make_polygon(pts, close=True)

    prisms, filled = [], 0
    min_area = np.pi * min_hole_mm ** 2 / 2     # twice the area of a tool-sized circle
    for loops in contours(grid, rho):
        holes = [l for l in loops[1:] if _area(l) >= min_area]
        filled += len(loops) - 1 - len(holes)
        loops = [loops[0]] + holes
        face = Face(wire(loops[0]), [wire(l) for l in loops[1:]])
        prisms.append(extrude(face, amount=t + 1.0, dir=Vector(*W)))
    if not prisms:
        raise ModelError("The density field has no material above 0.5")

    pieces = []
    for prism in prisms:
        cut = solid & prism
        if cut is not None:
            pieces.extend(cut.solids())
    pieces = [p for p in pieces if p.volume > 1e-3 * solid.volume]
    if not pieces:
        raise ModelError("Reconstruction produced no solid")
    pieces.sort(key=lambda s: -s.volume)
    best = pieces[0]
    info = {"pieces": len(pieces), "valid": bool(best.is_valid), "volume": float(best.volume),
            "faces": len(best.faces()), "connected": len(pieces) == 1, "small_holes_filled": filled}
    return best, info
