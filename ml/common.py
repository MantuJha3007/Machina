"""Problem set-up and fixed-size image encoding shared by training and inference."""
import numpy as np

from engine import pipeline
from engine.fea import Grid, Model
from engine.topopt import Simp

from . import problems

CANVAS = (64, 128)          # ny, nx
CHANNELS = 8


def make(family: str, seed: int):
    """Build the optimizer for one synthetic problem (same method as the application)."""
    rng = np.random.default_rng([seed, sorted(problems.FAMILIES).index(family)])
    profile, supports, loads = problems.FAMILIES[family](rng)
    vf = float(rng.uniform(0.3, 0.6))
    grid = Grid(profile, 1.0)
    model = Model(grid, 0.3, 1.0, supports, loads)
    setup = {"min_wall_mm": problems.RMIN, "keep_margin_mm": 3.0}
    solid, void = pipeline.keep_regions(grid, model, setup)
    simp = Simp(model, 1.0, problems.RMIN, solid, void, robust=True, boundary_padding=True)
    return simp, vf


def canvas_index(grid):
    """For each canvas cell the element it shows (-1 = outside). Large parts are shrunk."""
    ny, nx = grid.shape
    s = max(1.0, ny / CANVAS[0], nx / CANVAS[1])
    lookup = -np.ones((ny, nx), int)
    lookup[grid.index[:, 0], grid.index[:, 1]] = np.arange(grid.ne)
    j = ((np.arange(CANVAS[0]) + 0.5) * s).astype(int)
    i = ((np.arange(CANVAS[1]) + 0.5) * s).astype(int)
    out = -np.ones(CANVAS, int)
    jj, ii = np.nonzero(j[:, None] < ny)[0], np.nonzero(i < nx)[0]
    out[np.ix_(jj, ii)] = lookup[np.ix_(j[jj], i[ii])]
    return out, s


def encode(simp: Simp, vf: float) -> np.ndarray:
    model, grid = simp.model, simp.model.grid
    idx, s = canvas_index(grid)
    img = np.zeros((CHANNELS, *CANVAS), np.float32)
    inside = idx >= 0

    def paint(ch, values):
        img[ch][inside] = values[idx[inside]]

    fixed = np.zeros(model.ndof)
    fixed[model.fixed] = 1
    F = model.F.reshape(-1, 2)
    norm = np.abs(F).max()
    U = model.solve(simp.modulus(np.full(grid.ne, vf), 1.0))     # one cheap analysis of the start design
    energy = np.log10(np.maximum(model.unit_energy(U), 1e-12))
    energy = (energy - energy.max()) / 6 + 1                       # 1 = most strained, clipped at 0
    paint(0, np.ones(grid.ne))
    paint(1, simp.solid.astype(float))
    paint(2, fixed[model.edof].reshape(grid.ne, 4, 2).max((1, 2)))
    # loads: strongest nodal force on each element, dilated by keeping the extreme value
    for ch, c in ((3, 0), (4, 1)):
        per = F[grid.conn, c]
        paint(ch, per[np.arange(grid.ne), np.abs(per).argmax(1)] / norm)
    img[5][inside] = vf
    paint(6, np.clip(energy, 0, 1))
    img[7][inside] = min(s, 4) / 4
    return img


def to_image(grid, values) -> np.ndarray:
    idx, _s = canvas_index(grid)
    out = np.zeros(CANVAS, np.float32)
    out[idx >= 0] = values[idx[idx >= 0]]
    return out


def from_image(grid, img) -> np.ndarray:
    """Sample a canvas image back onto the elements."""
    _idx, s = canvas_index(grid)
    j = np.clip(((grid.index[:, 0] + 0.5) / s).astype(int), 0, CANVAS[0] - 1)
    i = np.clip(((grid.index[:, 1] + 0.5) / s).astype(int), 0, CANVAS[1] - 1)
    return img[j, i]
