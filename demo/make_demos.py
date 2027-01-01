"""Run four demo parts through the real pipeline and draw one figure for each.

    python demo/make_demos.py        (Docker must be running)
"""
import json
import sys
from pathlib import Path

import build123d as bd
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

from engine import benchmarks, pipeline  # noqa: E402
from engine.geometry import extract_profile, write_step  # noqa: E402


def two_foot_beam():
    """160 x 60 x 6 mm beam on two 5 mm feet with a load pad on top: the 'upload your own part' demo."""
    pts = [(0, 0), (0, -5), (20, -5), (20, 0), (140, 0), (140, -5), (160, -5), (160, 0),
           (160, 60), (90, 60), (90, 65), (70, 65), (70, 60), (0, 60), (0, 0)]
    solid = bd.extrude(bd.make_face(bd.Polyline(*pts)), 6, dir=(0, 0, 1)).solids()[0]
    profile = extract_profile(solid)

    def flat_edges(v, lo=-1e9, hi=1e9):
        return [e.id for e in profile.edges if np.allclose(e.points[:, 1], v)
                and e.points[:, 0].min() >= lo and e.points[:, 0].max() <= hi]

    lo, hi = profile.bounds
    u0, v0 = lo
    setup = benchmarks._base(supports=flat_edges(v0), loads=[{"edges": flat_edges(hi[1]), "force": [0.0, -3000.0]}],
                             volume_fraction=0.4, max_displacement_mm=0.2)
    return solid, profile, setup


DEMOS = [
    ("1_wall_bracket", "Wall bracket, 2000 N down", lambda: benchmarks.build("bracket")),
    ("2_robot_link", "Robot arm link, 800 N down", lambda: benchmarks.build("robot_link")),
    ("3_two_foot_beam", "Beam on two feet, 3000 N down (your own STEP file)", two_foot_beam),
    ("4_cantilever", "Slender cantilever, 100 N down", lambda: benchmarks.build("cantilever")),
]


def outline(ax, profile, setup):
    loaded = {i for load in setup["loads"] for i in load["edges"]}
    for e in profile.edges:
        colour = "#1565c0" if e.id in setup["supports"] else "#d2561e" if e.id in loaded else "#555555"
        ax.plot(*e.points.T, color=colour, lw=3 if colour != "#555555" else 1)


def figure(name, title, solid, profile, setup, out, result):
    fields = np.load(out / "fields_optimized.npz")
    mesh = np.load(out / "mesh_optimized.npz")
    fr = profile.frame
    d = mesh["nodes"] - np.array(fr["origin"])
    uv = np.stack([d @ np.array(fr["U"]), d @ np.array(fr["V"])], 1)
    height = d @ np.array(fr["W"])
    tris = mesh["tris"][:, :3]
    top = tris[(height[tris] > height.max() - 1e-3).all(1)]
    disp = np.linalg.norm(mesh["U"], axis=1)

    lo, hi = profile.bounds
    size = hi - lo
    rows = size[0] / size[1] > 5
    fig, axes = plt.subplots(3 if rows else 1, 1 if rows else 3,
                             figsize=(11, 7.5) if rows else (15, 5.2), layout="constrained")
    outline(axes[0], profile, setup)
    axes[0].set_title("1. Input (blue = fixed, orange = load)")

    c, h = fields["centres"], float(fields["h"])
    ix, iy = np.round((c - c.min(0)) / h).astype(int).T
    image = np.full((iy.max() + 1, ix.max() + 1), np.nan)
    image[iy, ix] = fields["density"]
    axes[1].imshow(image, origin="lower", cmap="Greys", vmin=0, vmax=1,
                   extent=[c[:, 0].min() - h / 2, c[:, 0].max() + h / 2,
                           c[:, 1].min() - h / 2, c[:, 1].max() + h / 2])
    axes[1].set_title("2. Optimizer: dark = keep material")

    shade = axes[2].tripcolor(uv[:, 0], uv[:, 1], top, disp, cmap="turbo", shading="gouraud")
    fig.colorbar(shade, ax=axes[2], label="displacement, mm", shrink=0.8)
    axes[2].set_title("3. Rebuilt CAD part, checked in CalculiX")
    for ax in axes:
        ax.set_aspect("equal")
        ax.set_xlim(lo[0] - 5, hi[0] + 5)
        ax.set_ylim(lo[1] - 5, hi[1] + 5)
        ax.set_xlabel("mm")

    a, b = result["original"]["verified"], result["optimized"]["verified"]
    status = result["status"]
    verdict = "all automated checks passed" if not status["failed"] else "FAILED: " + ", ".join(status["failed"])
    fig.suptitle(f"{title}\nmass {a['mass_kg'] * 1000:.0f} g to {b['mass_kg'] * 1000:.0f} g "
                 f"({result['mass_saving']:.0%} lighter)   max displacement {a['max_displacement']:.3f} to "
                 f"{b['max_displacement']:.3f} mm (limit {setup['max_displacement_mm']})   {verdict}",
                 color="#1b5e20" if not status["failed"] else "#b71c1c")
    fig.savefig(HERE / f"{name}.png", dpi=110)
    plt.close(fig)


def main():
    summary = []
    for name, title, build in DEMOS:
        solid, profile, setup = build()
        write_step(solid, HERE / f"{name}_input.step")
        out = HERE / "output" / name
        result = pipeline.run(solid, setup, out)
        figure(name, title, solid, profile, setup, out, result)
        a, b = result["original"]["verified"], result["optimized"]["verified"]
        row = {"demo": title, "mass_before_g": round(a["mass_kg"] * 1000, 1),
               "mass_after_g": round(b["mass_kg"] * 1000, 1), "saving": f"{result['mass_saving']:.1%}",
               "disp_before": round(a["max_displacement"], 3), "disp_after": round(b["max_displacement"], 3),
               "limit": setup["max_displacement_mm"], "safety_factor": round(b["safety_factor"], 2),
               "seconds": round(result["seconds"]), "failed": result["status"]["failed"],
               "load_N": setup["loads"][0]["force"]}
        summary.append(row)
        print(json.dumps(row), flush=True)
    (HERE / "output" / "summary.json").write_text(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()
