"""2D profile of a constant-thickness part. Pure geometry, no CAD kernel."""
from dataclasses import dataclass, field

import numpy as np
from matplotlib.path import Path as MplPath


@dataclass
class Edge:
    """One profile edge; in 3D it is one side face of the part."""
    id: int
    kind: str               # "line" | "circle" | "arc" | "curve"
    points: np.ndarray      # (n, 2) samples in order along the loop
    loop: int               # 0 = outer boundary, >0 = hole
    center: tuple | None = None
    radius: float | None = None

    def distance(self, p: np.ndarray) -> np.ndarray:
        """Distance from points p (m, 2) to this edge."""
        p = np.atleast_2d(p)
        if self.kind == "circle":
            return np.abs(np.linalg.norm(p - np.asarray(self.center), axis=1) - self.radius)
        a, b = self.points[:-1], self.points[1:]
        ab = b - a
        ab2 = np.maximum((ab ** 2).sum(1), 1e-30)
        best = np.full(len(p), np.inf)
        for i in range(len(a)):
            s = np.clip((p - a[i]) @ ab[i] / ab2[i], 0.0, 1.0)
            d = np.linalg.norm(p - (a[i] + s[:, None] * ab[i]), axis=1)
            best = np.minimum(best, d)
        return best

    @property
    def length(self) -> float:
        return float(np.linalg.norm(np.diff(self.points, axis=0), axis=1).sum())

    def to_json(self):
        return {"id": self.id, "kind": self.kind, "loop": self.loop,
                "points": np.round(self.points, 4).tolist(),
                "center": None if self.center is None else [float(c) for c in self.center],
                "radius": self.radius, "length": round(self.length, 3)}


@dataclass
class PartProfile:
    loops: list             # list of (n, 2) closed polylines (last point != first); loop 0 is outer
    edges: list             # list[Edge]
    thickness: float
    # Local frame in CAD coordinates: p = origin + u*U + v*V + w*W
    frame: dict = field(default_factory=lambda: {"origin": [0, 0, 0], "U": [1, 0, 0],
                                                 "V": [0, 1, 0], "W": [0, 0, 1]})

    @property
    def bounds(self):
        outer = self.loops[0]
        return outer.min(0), outer.max(0)

    def contains(self, p: np.ndarray) -> np.ndarray:
        inside = MplPath(self.loops[0]).contains_points(p)
        for hole in self.loops[1:]:
            inside &= ~MplPath(hole).contains_points(p)
        return inside

    def area(self) -> float:
        def poly(a):
            x, y = a[:, 0], a[:, 1]
            return 0.5 * abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1)))
        return float(poly(self.loops[0]) - sum(poly(h) for h in self.loops[1:]))

    def to_json(self):
        lo, hi = self.bounds
        return {"loops": [np.round(l, 4).tolist() for l in self.loops],
                "edges": [e.to_json() for e in self.edges],
                "thickness": self.thickness, "bounds": [lo.tolist(), hi.tolist()],
                "area": self.area()}
