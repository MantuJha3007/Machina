"""Checks for flat parts cut by waterjet, laser or 2.5-axis milling.

Measured on the profile of the exported solid, rasterised at `res` mm, using
morphological opening (thin walls) and closing (narrow slots, sharp inside corners).
"""
import numpy as np
from scipy.ndimage import distance_transform_edt, label

from .profile import PartProfile


def raster(profile: PartProfile, res: float, pad_mm: float):
    lo, hi = profile.bounds
    lo, hi = lo - pad_mm, hi + pad_mm
    nx, ny = (np.ceil((hi - lo) / res)).astype(int)
    if nx * ny > 12_000_000:
        raise ValueError("Part is too large for the manufacturing raster")
    x, y = np.meshgrid(lo[0] + (np.arange(nx) + 0.5) * res, lo[1] + (np.arange(ny) + 0.5) * res)
    return profile.contains(np.stack([x.ravel(), y.ravel()], 1)).reshape(ny, nx)


def _same_grid(profile, ref, res, pad_mm, shape):
    """Rasterise `profile` on the pixel grid used for `ref`."""
    lo = ref.bounds[0] - pad_mm
    x, y = np.meshgrid(lo[0] + (np.arange(shape[1]) + 0.5) * res, lo[1] + (np.arange(shape[0]) + 0.5) * res)
    return profile.contains(np.stack([x.ravel(), y.ravel()], 1)).reshape(shape)


def _opening(mask, r_px):
    core = distance_transform_edt(mask) > r_px
    if not core.any():
        return np.zeros_like(mask)
    return (distance_transform_edt(~core) <= r_px) & mask


def _closing(mask, r_px):
    grown = distance_transform_edt(~mask) <= r_px
    return (distance_transform_edt(grown) > r_px) | mask


def _blobs(diff, res, min_area):
    lab, n = label(diff, structure=np.ones((3, 3)))
    if n == 0:
        return 0, 0.0
    areas = np.bincount(lab.ravel())[1:] * res ** 2
    big = areas[areas > min_area]
    return int(len(big)), float(big.max()) if len(big) else 0.0


def check(profile: PartProfile, setup: dict, pieces: int = 1, original: PartProfile | None = None) -> list:
    """`original`: violations already present in the input CAD are reported separately."""
    wall, tool, radius = setup["min_wall_mm"], setup["tool_diameter_mm"], setup["min_radius_mm"]
    res = max(0.1, min(0.25, min(wall, tool) / 12))
    mask = raster(profile, res, pad_mm=max(tool, 2 * radius) + 1)
    out = []

    def add(name, status, measured, limit):
        out.append({"name": name, "status": status, "measured": measured, "limit": limit})

    add("Single connected piece", "pass" if pieces == 1 else "fail", f"{pieces} piece(s)", "1")

    # A convex right-angle corner loses 0.215 r^2 under opening: not a thin wall.
    r = wall / 2
    n, worst = _blobs(mask & ~_opening(mask, r / res), res, 0.6 * r ** 2)
    add("Minimum wall width", "pass" if n == 0 else "fail",
        f"{n} region(s) thinner than limit" + (f", largest {worst:.1f} mm²" if n else ""),
        f"{wall} mm")

    r = tool / 2
    n, worst = _blobs(_closing(mask, r / res) & ~mask, res, 0.6 * r ** 2)
    add("Slot and opening width (tool or kerf)", "pass" if n == 0 else "fail",
        f"{n} region(s) too narrow" + (f", largest {worst:.1f} mm²" if n else ""), f"{tool} mm")

    # A sharp 90 degree inside corner gains 0.215 R^2 under closing.
    tight = _closing(mask, radius / res) & ~mask
    existing = np.zeros_like(tight)
    inherited = 0
    min_area = max(0.1 * radius ** 2, 6 * res ** 2)
    if original is not None:
        before = _same_grid(original, profile, res, max(tool, 2 * radius) + 1, mask.shape)
        existing = _closing(before, radius / res) & ~before
        inherited, _ = _blobs(existing, res, min_area)
    near_existing = distance_transform_edt(~existing) <= radius / res if existing.any() else existing
    n, worst = _blobs(tight & ~near_existing, res, min_area)
    add("Inside corner radius (new cuts)", "pass" if n == 0 else "fail",
        f"{n} corner(s) or gap(s) tighter than limit", f"{radius} mm")
    if inherited:
        add("Inside corner radius (input CAD)", "warning",
            f"{inherited} sharp corner(s) already in the uploaded part", f"{radius} mm")

    for name in ("Buckling", "Fatigue", "Vibration (modal)", "Bolted-joint contact",
                 "Out-of-plane loads"):
        add(name, "not checked", "-", "-")
    return out
