"""End-to-end job: baseline -> optimise -> rebuild -> verify -> check -> export."""
import json
import platform
import time
from pathlib import Path

import numpy as np
import scipy

from . import __version__
from .fea import Grid, Model, ModelError
from .geometry import extract_profile, write_step, write_stl
from .manufacturing import check
from .materials import MATERIALS
from .rebuild import rebuild
from .topopt import Simp
from .verify import analyse

REQUIRED = ("material", "supports", "loads", "volume_fraction", "max_displacement_mm",
            "safety_factor", "min_wall_mm", "tool_diameter_mm", "min_radius_mm", "element_size_mm")


def validate_setup(setup: dict, profile) -> dict:
    missing = [k for k in REQUIRED if k not in setup]
    if missing:
        raise ModelError(f"Missing settings: {', '.join(missing)}")
    if setup["material"] not in MATERIALS:
        raise ModelError("Unknown material")
    ranges = {"volume_fraction": (0.05, 0.95), "max_displacement_mm": (1e-4, 1e3),
              "safety_factor": (1.0, 20.0), "min_wall_mm": (0.5, 100), "tool_diameter_mm": (0.1, 100),
              "min_radius_mm": (0.1, 50), "element_size_mm": (0.2, 20)}
    for key, (lo, hi) in ranges.items():
        v = setup[key]
        if not isinstance(v, (int, float)) or not lo <= v <= hi:
            raise ModelError(f"{key} must be between {lo} and {hi}")
    ids = {e.id for e in profile.edges}
    used = list(setup["supports"]) + [e for l in setup["loads"] for e in l.get("edges", [])]
    if any(e not in ids for e in used):
        raise ModelError("A support or load refers to an edge that does not exist")
    if any(not l.get("edges") for l in setup["loads"]):
        raise ModelError("A load has no edges")
    return setup


def keep_regions(grid: Grid, model: Model, setup: dict):
    """Solid rim around supports, loads and holes; user circles and rectangles."""
    margin = setup.get("keep_margin_mm") or max(4.0, 1.2 * setup["min_wall_mm"])
    prof = grid.profile
    used = set(model.support_edges) | set(model.load_edges)
    solid = np.zeros(grid.ne, bool)
    for e in prof.edges:
        if e.id in used or e.kind == "circle":
            solid |= e.distance(grid.centres) < margin
    void = np.zeros(grid.ne, bool)
    for key, mask in (("keep_solid", solid), ("keep_void", void)):
        for reg in setup.get(key, []):
            c = grid.centres
            if reg["type"] == "circle":
                mask |= np.hypot(c[:, 0] - reg["u"], c[:, 1] - reg["v"]) <= reg["r"]
            elif reg["type"] == "rect":
                mask |= ((c[:, 0] >= reg["u0"]) & (c[:, 0] <= reg["u1"]) &
                         (c[:, 1] >= reg["v0"]) & (c[:, 1] <= reg["v1"]))
            else:
                raise ModelError(f"Unknown region type {reg['type']}")
    if (void & solid & model.near_bc(grid.h)).any():
        raise ModelError("A keep-empty region overlaps a support or load")
    return solid, void


def filter_radius(setup: dict) -> float:
    return setup.get("filter_radius_mm") or max(setup["min_wall_mm"], setup["tool_diameter_mm"],
                                              2.0 * setup["element_size_mm"])


def build_model(profile, setup):
    mat = MATERIALS[setup["material"]]
    grid = Grid(profile, setup["element_size_mm"])
    model = Model(grid, mat["nu"], profile.thickness, setup["supports"], setup["loads"])
    return grid, model, mat


def baseline_2d(grid, model, mat):
    Ee = np.full(grid.ne, mat["E"])
    U, residual = model.solve(Ee, with_residual=True)
    _eps, _sig, vm = model.strain_stress(U, Ee)
    return {"compliance": float(model.F @ U), "residual": residual,
            "max_displacement": float(np.linalg.norm(U.reshape(-1, 2), axis=1).max()),
            "reaction": model.reactions(Ee, U).tolist()}, U, vm


def _fields(grid, model, rho, U, Ee):
    eps, _sig, vm = model.strain_stress(U, Ee)
    disp = np.linalg.norm(U.reshape(-1, 2)[grid.conn], axis=2).mean(1)
    solid = rho > 0.5
    return {"density": rho, "displacement": disp, "von_mises": np.where(solid, vm, 0.0),
            "strain": np.abs(eps).max(1), "energy": Ee * model.unit_energy(U) / model.thickness * 1.0}


def _strip(res):
    return {k: v for k, v in res.items() if k != "mesh"}


def run(solid, setup: dict, outdir, progress=None, mode: str = "optimize", x0=None) -> dict:
    """Run one job and write all files to outdir. progress(stage, data) may return False to cancel."""
    outdir = Path(outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    t0 = time.perf_counter()
    say = progress or (lambda stage, data=None: True)

    profile = extract_profile(solid)
    validate_setup(setup, profile)
    say("mesh", None)
    grid, model, mat = build_model(profile, setup)
    maxh = setup.get("verify_mesh_mm") or max(2.0, min(profile.thickness / 2, setup["min_wall_mm"] / 1.5))

    say("baseline", None)
    base2d, U0, _vm0 = baseline_2d(grid, model, mat)
    base_fields = _fields(grid, model, np.ones(grid.ne), U0, np.full(grid.ne, mat["E"]))
    np.savez_compressed(outdir / "fields_baseline.npz", centres=grid.centres, h=grid.h, **base_fields)
    base3d = analyse(solid, profile, setup, mat, maxh)

    result = {"mode": mode, "setup": setup, "material": mat, "grid": {"elements": grid.ne, "h": grid.h},
              "original": {"predicted_2d": base2d, "verified": _strip(base3d)},
              "versions": {"engine": __version__, "python": platform.python_version(),
                           "numpy": np.__version__, "scipy": scipy.__version__}}
    _save_mesh(outdir / "mesh_original.npz", base3d)
    if mode == "baseline":
        result["seconds"] = time.perf_counter() - t0
        (outdir / "result.json").write_text(json.dumps(result, indent=1))
        return result

    say("optimize", None)
    solid_mask, void_mask = keep_regions(grid, model, setup)
    simp = Simp(model, mat["E"], filter_radius(setup), solid_mask, void_mask,
                robust=setup.get("robust", True),
                boundary_padding=setup.get("boundary_padding", True))
    last = [0.0]

    def on_iter(entry, rho):
        now = time.perf_counter()
        if now - last[0] > 1.0:
            last[0] = now
            np.save(outdir / "live_density.tmp.npy", rho.astype(np.float32))
            try:
                (outdir / "live_density.tmp.npy").replace(outdir / "live_density.npy")
            except PermissionError:
                pass                      # a reader has it open; next tick will write again
        return say("optimize", entry)

    from .topopt import SHORT_SCHEDULE
    opt = simp.run(setup["volume_fraction"], x0=x0, callback=on_iter,
                   schedule=SHORT_SCHEDULE if x0 is not None else None)
    Ee = simp.modulus(opt["rho"], opt["p"])
    fields = _fields(grid, model, opt["rho"], opt["U"], Ee)
    np.savez_compressed(outdir / "fields_optimized.npz", centres=grid.centres, h=grid.h,
                        solid=solid_mask, void=void_mask, **fields)

    say("rebuild", None)
    part, info = rebuild(solid, grid, opt["rho"], min_hole_mm=setup["tool_diameter_mm"])
    write_step(part, outdir / "optimized.step")
    write_stl(part, outdir / "optimized.stl")

    say("verify", None)
    ver = analyse(part, profile, setup, mat, maxh)
    _save_mesh(outdir / "mesh_optimized.npz", ver)
    finer = analyse(part, profile, setup, mat, maxh * 0.65)
    mesh_change = abs(finer["max_displacement"] - ver["max_displacement"]) / finer["max_displacement"]
    ratio = ver["volume"] / base3d["volume"]
    thin = analyse(solid, profile, setup, mat, maxh, thickness_scale=ratio)

    say("checks", None)
    checks = check(extract_profile(part), setup, info["pieces"], original=profile)

    sf_req = setup["safety_factor"]
    limits = [
        {"name": "Maximum displacement", "measured": finer["max_displacement"],
         "limit": setup["max_displacement_mm"],
         "status": "pass" if finer["max_displacement"] <= setup["max_displacement_mm"] else "fail"},
        {"name": "Safety factor (outside exclusion zone)", "measured": finer["safety_factor"],
         "limit": sf_req, "status": "pass" if finer["safety_factor"] >= sf_req else "fail"},
        {"name": "Mesh refinement (displacement change)", "measured": mesh_change, "limit": 0.02,
         "status": "pass" if mesh_change < 0.02 else "fail"},
        {"name": "Optimizer converged", "measured": opt["history"][-1]["change"], "limit": 0.01,
         "status": "pass" if opt["converged"] else "fail"},
    ]
    # The density model and the rebuilt CAD part must agree.
    gap = abs(finer["compliance"] - opt["compliance"]) / opt["compliance"]
    limits.append({"name": "Density model vs rebuilt part (compliance gap)", "measured": gap,
                   "limit": 0.10, "status": "pass" if gap < 0.10 else "fail"})

    failed = [c["name"] for c in limits + checks if c["status"] == "fail"]
    result.update({
        "optimization": {"compliance": opt["compliance"], "iterations": opt["iterations"],
                         "converged": opt["converged"], "volume_fraction": opt["volume"],
                         "seconds": opt["seconds"], "history": opt["history"],
                         "filter_radius_mm": filter_radius(setup),
                         "gray_fraction": float(((opt["rho"] > 0.1) & (opt["rho"] < 0.9)).mean())},
        "rebuild": info,
        "optimized": {"verified": _strip(finer), "coarse": _strip(ver)},
        "thinned_plate": {"verified": _strip(thin), "thickness_mm": profile.thickness * ratio},
        "mass_saving": 1 - finer["mass_kg"] / base3d["mass_kg"],
        "limits": limits, "checks": checks,
        "status": {"label": "Independently verified" if not failed else "Checks failed",
                   "failed": failed},
    })
    result["seconds"] = time.perf_counter() - t0
    (outdir / "result.json").write_text(json.dumps(result, indent=1))
    return result


def _save_mesh(path, res):
    m = res["mesh"]
    np.savez_compressed(path, nodes=m["nodes"].astype(np.float32), tris=m["tris"],
                        U=m["U"].astype(np.float32))


def run_search(solid, setup: dict, outdir, progress=None, trials: int = 4) -> dict:
    """Find the lightest volume fraction whose design passes every check (bisection)."""
    import shutil
    outdir = Path(outdir)
    say = progress or (lambda stage, data=None: True)
    lo, hi = 0.15, 0.85
    vf = setup["volume_fraction"]
    history, best, last = [], None, None
    for k in range(trials):
        sub = outdir / f"trial{k}"
        trial_setup = {**setup, "volume_fraction": round(vf, 4)}
        say("trial", {"trial": k + 1, "of": trials, "volume_fraction": trial_setup["volume_fraction"]})
        try:
            r = run(solid, trial_setup, sub, progress)
        except ValueError as exc:                # infeasible at this volume: need more material
            history.append({"volume_fraction": vf, "passed": False, "reason": str(exc)})
            lo = vf
            vf = (lo + hi) / 2
            continue
        passed = not r["status"]["failed"]
        history.append({"volume_fraction": trial_setup["volume_fraction"], "passed": passed,
                        "mass_g": r["optimized"]["verified"]["mass_kg"] * 1000,
                        "reason": ", ".join(r["status"]["failed"])})
        last = (sub, r)
        if passed:
            best, hi = (sub, r), vf
        else:
            lo = vf
        vf = (lo + hi) / 2
    chosen = best or last
    if chosen is None:
        raise ModelError("No trial produced a design: " + history[-1]["reason"])
    sub, result = chosen
    for f in sub.iterdir():
        shutil.copy2(f, outdir / f.name)
    for k in range(trials):
        shutil.rmtree(outdir / f"trial{k}", ignore_errors=True)
    result["mode"] = "search"
    result["search"] = {"trials": history, "found_passing_design": best is not None}
    (outdir / "result.json").write_text(json.dumps(result, indent=1))
    return result
