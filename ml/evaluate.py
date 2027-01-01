"""Compare optimizer starting points on problems never used for training.

    python -m ml.evaluate            writes ml/RESULTS.md and ml/results.json
"""
import argparse
import json
import time
from pathlib import Path

import numpy as np
import torch
from scipy import sparse
from scipy.sparse.csgraph import connected_components

from engine.topopt import SHORT_SCHEDULE

from . import common, problems
from .generate import DATA
from .warmstart import predict

HERE = Path(__file__).resolve().parent
METHODS = {"cold": "Cold start, full schedule (the application default)",
           "short": "Uniform start, short schedule (no AI: control)",
           "nearest": "Nearest training case, short schedule",
           "unet": "U-Net ensemble, short schedule"}


def connected(simp, rho) -> bool:
    """Do supports and loads sit on one body of kept (rho > 0.5) elements?"""
    model, grid = simp.model, simp.model.grid
    keep = rho > 0.5
    rows = np.repeat(np.arange(grid.ne), 4)[np.repeat(keep, 4)]
    cols = grid.conn[keep].ravel()
    inc = sparse.csr_matrix((np.ones(len(rows)), (rows, cols)), shape=(grid.ne, grid.nn))
    _n, lab = connected_components(inc @ inc.T, directed=False)
    loaded = np.nonzero(model.F.reshape(-1, 2).any(1))[0]
    fixed = np.unique(model.fixed // 2)
    of_nodes = lambda nodes: set(lab[np.nonzero(keep & np.isin(grid.conn, nodes).any(1))[0]])
    a, b = of_nodes(loaded), of_nodes(fixed)
    return bool(a) and bool(a & b)


def benchmark_rows():
    """The three application parts, whose setups (size, filter radius) differ from training."""
    from engine import benchmarks, pipeline
    from engine.geometry import extract_profile
    from engine.topopt import Simp

    from .warmstart import DISAGREEMENT_LIMIT

    out = []
    for name in ("cantilever", "bracket", "robot_link"):
        solid, _profile, setup = benchmarks.build(name)
        grid, model, mat = pipeline.build_model(extract_profile(solid), setup)
        keep, void = pipeline.keep_regions(grid, model, setup)
        simp = Simp(model, mat["E"], pipeline.filter_radius(setup), keep, void, robust=True,
                    boundary_padding=True)
        vf = setup["volume_fraction"]
        cold = simp.run(vf)
        short = simp.run(vf, schedule=SHORT_SCHEDULE)
        mean, spread = predict(common.encode(simp, vf))
        warm = simp.run(vf, schedule=SHORT_SCHEDULE, x0=common.from_image(grid, mean))
        for method, r in (("cold", cold), ("short", short), ("unet", warm)):
            out.append({"part": name, "method": method, "iterations": r["iterations"], "seconds": r["seconds"],
                        "gap": r["compliance"] / cold["compliance"] - 1, "converged": r["converged"],
                        "connected": connected(simp, r["rho"]), "spread": spread,
                        "rejected": spread > DISAGREEMENT_LIMIT})
        print(name, "done", flush=True)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-family", type=int, default=20)
    a = ap.parse_args()
    d = np.load(DATA / "train.npz")
    train_x, train_design = d["x"], d["design"]
    flat = torch.from_numpy(train_x[:, [0, 1, 2, 3, 4, 5]].reshape(len(train_x), -1))
    torch.set_num_threads(1)                 # single thread everywhere: fair wall times

    rows = []
    for family in problems.FAMILIES:
        done, seed = 0, 1_000_000           # seeds never used in training
        while done < a.per_family:
            seed += 1
            try:
                simp, vf = common.make(family, seed)
                cold = simp.run(vf)
            except ValueError:
                continue
            done += 1
            results = {"cold": (cold, 0.0)}
            results["short"] = (simp.run(vf, schedule=SHORT_SCHEDULE), 0.0)

            t = time.perf_counter()
            img = common.encode(simp, vf)
            enc_s = time.perf_counter() - t
            t = time.perf_counter()
            q = torch.from_numpy(img[[0, 1, 2, 3, 4, 5]].reshape(1, -1))
            nn_i = int(torch.cdist(q, flat).argmin())
            x0 = common.from_image(simp.model.grid, train_design[nn_i])
            results["nearest"] = (simp.run(vf, schedule=SHORT_SCHEDULE, x0=x0), enc_s + time.perf_counter() - t)

            t = time.perf_counter()
            mean, spread = predict(img)
            x0 = common.from_image(simp.model.grid, mean)
            infer_s = enc_s + time.perf_counter() - t
            results["unet"] = (simp.run(vf, schedule=SHORT_SCHEDULE, x0=x0), infer_s)

            for method, (r, extra) in results.items():
                rows.append({
                    "family": family, "unseen": family in problems.UNSEEN_FAMILIES, "seed": seed,
                    "method": method, "iterations": r["iterations"], "seconds": r["seconds"] + extra,
                    "gap": r["compliance"] / cold["compliance"] - 1,
                    "volume_error": abs(r["volume"] - vf), "converged": r["converged"],
                    "connected": connected(simp, r["rho"]), "spread": spread if method == "unet" else None})
            print(f"{family} {done}/{a.per_family}", flush=True)
    (HERE / "results.json").write_text(json.dumps(rows))
    parts = benchmark_rows()
    (HERE / "benchmark_parts.json").write_text(json.dumps(parts, indent=1))
    write_report(rows, parts)


def _stats(rows, method, unseen):
    sel = [r for r in rows if r["method"] == method and r["unseen"] == unseen]
    cold = {(r["family"], r["seed"]): r for r in rows if r["method"] == "cold"}
    med = lambda k: float(np.median([r[k] for r in sel]))
    return {
        "n": len(sel), "iterations": med("iterations"), "seconds": med("seconds"),
        "iter_saving": float(np.median([1 - r["iterations"] / cold[r["family"], r["seed"]]["iterations"] for r in sel])),
        "time_saving": float(np.median([1 - r["seconds"] / cold[r["family"], r["seed"]]["seconds"] for r in sel])),
        "gap_median": med("gap"), "gap_p95": float(np.percentile([r["gap"] for r in sel], 95)),
        "volume_error_max": max(r["volume_error"] for r in sel),
        "not_converged": sum(not r["converged"] for r in sel),
        "disconnected": sum(not r["connected"] for r in sel)}


def write_report(rows, parts):
    out = ["# Warm-start experiment", "",
           "Generated by `python -m ml.evaluate`. Every design below was produced by the physics "
           "optimizer; the methods differ only in where it starts. Compliance gap is relative to the "
           "cold start (negative = stiffer). Times are single-threaded on this machine and include "
           "encoding and inference.", ""]
    verdicts = {}
    for unseen, title in ((False, "Trained families, new seeds"), (True, "Unseen families (L-bracket, link)")):
        out += [f"## {title}", "",
                "| Method | Cases | Median iterations | Median time (s) | Median iteration saving | "
                "Median time saving | Gap median | Gap 95th pct | Max volume error | Not converged | Disconnected |",
                "| " + " | ".join(["---"] * 11) + " |"]
        for m, label in METHODS.items():
            s = _stats(rows, m, unseen)
            verdicts[m, unseen] = s
            out.append(f"| {label} | {s['n']} | {s['iterations']:.0f} | {s['seconds']:.2f} | "
                       f"{s['iter_saving']:.1%} | {s['time_saving']:.1%} | {s['gap_median']:+.2%} | "
                       f"{s['gap_p95']:+.2%} | {s['volume_error_max']:.4f} | {s['not_converged']} | "
                       f"{s['disconnected']} |")
        out.append("")
    u, c = verdicts["unet", True], verdicts["short", True]
    keep = u["iter_saving"] >= 0.30 and u["gap_p95"] <= 0.05 and u["disconnected"] == 0
    beats_control = u["iterations"] <= 0.9 * c["iterations"] or u["gap_p95"] <= c["gap_p95"] - 0.02
    out += ["## Verdict", "",
            "Keep rule from the blueprint, on unseen families: at least 30% fewer iterations, "
            "95th-percentile gap at most 5%, no invalid design.", "",
            f"- U-Net meets the keep rule: **{'yes' if keep else 'no'}**.",
            f"- U-Net is better than the same shortened schedule without AI "
            f"(10% fewer iterations, or 2 points lower 95th-percentile gap): "
            f"**{'yes' if beats_control else 'no'}**.", ""]
    out += ["## The application's own sample parts", "",
            "| Part | Method | Iterations | Time (s) | Compliance gap | Converged | Connected |",
            "| --- | --- | --- | --- | --- | --- | --- |"]
    out += [f"| {r['part']} | {METHODS[r['method']]} | {r['iterations']} | {r['seconds']:.1f} | "
            f"{r['gap']:+.2%} | {'yes' if r['converged'] else 'no'} | {'yes' if r['connected'] else 'no'} |"
            for r in parts]
    rejected = sorted({r["part"] for r in parts if r["rejected"]})
    out += ["", "The application would reject the prediction (models disagree) for: "
            + (", ".join(rejected) or "none of these parts") + ".", ""]
    (HERE / "RESULTS.md").write_text("\n".join(out), encoding="utf-8")


if __name__ == "__main__":
    main()
