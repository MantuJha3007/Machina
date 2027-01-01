"""PDF engineering report."""
from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

STYLES = getSampleStyleSheet()


def _figure(fig, width_mm):
    buf = BytesIO()
    fig.savefig(buf, format="png", dpi=160, bbox_inches="tight")
    w, h = fig.get_size_inches()
    plt.close(fig)
    buf.seek(0)
    return Image(buf, width=width_mm * mm, height=width_mm * mm * h / w)


def _field_plot(npz, key, title, cmap, vmax=None):
    d = np.load(npz)
    c, h, v = d["centres"], float(d["h"]), d[key]
    lo = c.min(0) - h / 2
    ij = np.round((c - lo) / h - 0.5).astype(int)
    img = np.full((ij[:, 1].max() + 1, ij[:, 0].max() + 1), np.nan)
    img[ij[:, 1], ij[:, 0]] = v
    ny, nx = img.shape
    fig, ax = plt.subplots(figsize=(6, max(1.6, 6 * ny / nx + 0.6)))
    m = ax.imshow(img, origin="lower", cmap=cmap, vmin=0, vmax=vmax, interpolation="nearest",
                  extent=[lo[0], lo[0] + nx * h, lo[1], lo[1] + ny * h])
    ax.set_title(title, fontsize=10)
    ax.set_xlabel("mm")
    fig.colorbar(m, ax=ax, shrink=0.8)
    return _figure(fig, 150)


def _table(rows, widths=None):
    cells = [[Paragraph(escape(str(c)), STYLES["BodyText"]) for c in row] for row in rows]
    t = Table(cells, colWidths=widths, repeatRows=1)
    t.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.4, colors.grey),
                           ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e8eaed")),
                           ("VALIGN", (0, 0), (-1, -1), "TOP")]))
    return t


def write_report(rundir, result: dict, title: str, path=None):
    rundir = Path(rundir)
    path = Path(path or rundir / "report.pdf")
    P = lambda s, st="BodyText": Paragraph(s, STYLES[st])
    setup, mat = result["setup"], result["material"]
    story = [P(escape(title), "Title"),
             P("Engineering evidence report. It records what was computed and which checks ran. "
               "It is <b>not a certification</b>; an engineer must review it before manufacture."),
             P("Inputs", "Heading2")]
    rows = [["Setting", "Value"], ["Material", mat["name"]],
            ["Young's modulus / Poisson's ratio", f"{mat['E']:.0f} MPa / {mat['nu']}"],
            ["Yield strength / density", f"{mat['yield']:.0f} MPa / {mat['density']:.0f} kg/m3"],
            ["Material data source", mat["source"]],
            ["Supports (edge ids, fully fixed)", ", ".join(map(str, setup["supports"]))],
            ["Loads", "; ".join(f"edges {l['edges']}: Fx {l['force'][0]:g} N, Fy {l['force'][1]:g} N"
                                for l in setup["loads"])],
            ["Volume fraction", setup["volume_fraction"]],
            ["Displacement limit / safety factor", f"{setup['max_displacement_mm']} mm / {setup['safety_factor']}"],
            ["Min wall / tool / inside radius",
             f"{setup['min_wall_mm']} / {setup['tool_diameter_mm']} / {setup['min_radius_mm']} mm"],
            ["Element size", f"{setup['element_size_mm']} mm ({result['grid']['elements']} elements)"]]
    story.append(_table(rows, [65 * mm, 105 * mm]))
    o = result["original"]["verified"]
    story += [P("Results (CalculiX, 3D quadratic tetrahedra)", "Heading2")]
    entries = [("Original solid", o)]
    if "optimized" in result:
        entries += [("Thinner plate, same mass", result["thinned_plate"]["verified"]),
                    ("Optimized", result["optimized"]["verified"])]
    rows = [["Part", "Mass g", "Compliance N mm", "Max disp. mm", "von Mises MPa (peak)", "Safety factor"]]
    for label, v in entries:
        rows.append([label, f"{v['mass_kg'] * 1000:.1f}", f"{v['compliance']:.2f}",
                     f"{v['max_displacement']:.4f}",
                     f"{v['max_von_mises']:.1f} ({v['max_von_mises_peak']:.1f})",
                     f"{v['safety_factor']:.2f}"])
    story.append(_table(rows, [44 * mm, 20 * mm, 26 * mm, 24 * mm, 34 * mm, 22 * mm]))
    story.append(P(f"Stress values exclude {o['stress_exclusion_mm']:g} mm around supports and loads; "
                   "peak values in brackets include them and depend on the mesh."))
    if "optimized" in result:
        opt = result["optimization"]
        story += [P(f"<b>Status: {escape(result['status']['label'])}</b>. Mass saving "
                    f"{result['mass_saving']:.1%}."),
                  P("Checks", "Heading2")]
        rows = [["Check", "Result", "Measured", "Limit"]]
        for c in result["limits"] + result["checks"]:
            m = c["measured"]
            rows.append([c["name"], c["status"], f"{m:.4g}" if isinstance(m, float) else m, c["limit"]])
        story.append(_table(rows, [62 * mm, 22 * mm, 60 * mm, 26 * mm]))
        story += [P("Material distribution", "Heading2"),
                  _field_plot(rundir / "fields_optimized.npz", "density", "Density (0 = removed, 1 = kept)",
                              "Greys", 1), Spacer(1, 4 * mm),
                  _field_plot(rundir / "fields_baseline.npz", "von_mises",
                              "Original part: von Mises stress, MPa (2D model)", "turbo"),
                  _field_plot(rundir / "fields_optimized.npz", "von_mises",
                              "Optimized: von Mises stress, MPa (2D model)", "turbo")]
        fig, ax = plt.subplots(figsize=(6, 2.6))
        ax.plot([h["iteration"] for h in opt["history"]], [h["compliance"] for h in opt["history"]])
        ax.set_xlabel("iteration")
        ax.set_ylabel("objective, N mm")
        story += [P("Convergence", "Heading2"),
                  P(f"{opt['iterations']} iterations, converged: {'yes' if opt['converged'] else 'NO'}. "
                    "The curve is the optimization objective: compliance of the eroded (slimmer) design used "
                    "to enforce minimum width, so it is higher than the final part. Jumps occur where "
                    "penalization or projection sharpness is raised."),
                  _figure(fig, 150)]
    if "search" in result:
        story += [P("Volume search", "Heading2"),
                  _table([["Volume fraction", "Passed", "Reason"]] +
                         [[f"{t['volume_fraction']:.3f}", "yes" if t["passed"] else "no", t["reason"] or "-"]
                          for t in result["search"]["trials"]], [40 * mm, 20 * mm, 110 * mm])]
    story += [P("Assumptions and limits", "Heading2"),
              P("Linear elasticity, small strains, static load, isotropic material. Supports are fully "
                "fixed faces, which is stiffer than a real bolted joint. The optimizer uses a 2D "
                "plane-stress model. Buckling, fatigue, vibration, contact, thermal and out-of-plane "
                "loads are not analysed. No physical test has been done."),
              P("Software: " + escape(", ".join(f"{k} {v}" for k, v in result["versions"].items())))]
    SimpleDocTemplate(str(path), pagesize=A4, title=title, leftMargin=20 * mm, rightMargin=20 * mm).build(story)
    return path
