import numpy as np

from engine.fea import Grid, Model
from engine.profile import Edge, PartProfile


def rectangle(w, h, t=1.0):
    p = np.array([[0, 0], [w, 0], [w, h], [0, h]], float)
    edges = [Edge(i, "line", np.array([p[i], p[(i + 1) % 4]]), 0) for i in range(4)]
    return PartProfile([p], edges, t)          # edges: 0 bottom, 1 right, 2 top, 3 left


def cantilever_model(w, h, size, force=-100.0, t=10.0, nu=0.33):
    grid = Grid(rectangle(w, h, t), size)
    return grid, Model(grid, nu, t, [3], [{"edges": [1], "force": [0.0, force]}])
