"""Independent 3D verification: Netgen quadratic tetrahedra solved by CalculiX.

Shares only the CAD geometry and the load/support definition with the optimiser;
element type, mesh, assembly and solver are all different code.
"""
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from netgen.occ import OCCGeometry

from .geometry import write_step
from .profile import PartProfile

CCX_IMAGE = os.environ.get("LWD_CCX_IMAGE", "lwd-ccx")
PAIRS = [(0, 1), (1, 2), (2, 0), (0, 3), (1, 3), (2, 3)]     # CalculiX C3D10 mid-node order


class VerificationError(RuntimeError):
    pass


def mesh_solid(solid, maxh: float):
    """Return nodes (n,3), tets (m,10) in C3D10 order and surface triangles (k,6)."""
    with tempfile.TemporaryDirectory() as tmp:
        step = Path(tmp) / "part.step"
        write_step(solid, step)
        mesh = OCCGeometry(str(step)).GenerateMesh(maxh=maxh)
    mesh.SecondOrder()
    nodes = np.array([p.p for p in mesh.Points()], float)
    tets = np.array([[v.nr - 1 for v in el.points] for el in mesh.Elements3D()], int)
    tris = np.array([[v.nr - 1 for v in el.points] for el in mesh.Elements2D()], int)
    if len(tets) == 0 or tets.shape[1] != 10:
        raise VerificationError("Meshing failed to produce quadratic tetrahedra")

    corners, mids = tets[:, :4].copy(), tets[:, 4:]
    p = nodes[corners]
    vol = np.einsum("ei,ei->e", np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), p[:, 3] - p[:, 0])
    neg = vol < 0
    corners[neg, 1], corners[neg, 2] = corners[neg, 2], corners[neg, 1].copy()
    # Netgen orders mid-edge nodes differently: match each to its nearest edge midpoint.
    mid_xyz = nodes[mids]
    ordered = np.empty_like(mids)
    rows = np.arange(len(tets))
    for k, (a, b) in enumerate(PAIRS):
        target = (nodes[corners[:, a]] + nodes[corners[:, b]]) / 2
        idx = np.linalg.norm(mid_xyz - target[:, None, :], axis=2).argmin(1)
        ordered[:, k] = mids[rows, idx]
    if (np.sort(ordered, 1) != np.sort(mids, 1)).any():
        raise VerificationError("Could not order mid-edge nodes")
    return nodes, np.hstack([corners, ordered]), tris


def local_coords(nodes, profile: PartProfile):
    fr = profile.frame
    d = nodes - np.array(fr["origin"], float)
    return np.stack([d @ np.array(fr["U"]), d @ np.array(fr["V"])], 1), d @ np.array(fr["W"])


def face_triangles(nodes, tris, profile, edge_ids):
    """Surface triangles lying on the side faces of the given profile edges."""
    uv, _w = local_coords(nodes, profile)
    on = np.zeros(len(nodes), bool)
    surf = np.unique(tris)
    for e in profile.edges:
        if e.id in edge_ids:
            on[surf] |= e.distance(uv[surf]) < 0.02
    sel = tris[on[tris].all(1)]
    # Reject triangles on a cap face that merely touch the edge.
    p = nodes[sel[:, :3]]
    nrm = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-30)
    return sel[np.abs(nrm @ np.array(profile.frame["W"])) < 0.5]


def nodal_loads(nodes, tris, profile, loads):
    """Consistent nodal forces for uniform traction on 6-node triangles."""
    F = np.zeros((len(nodes), 3))
    U, V = np.array(profile.frame["U"]), np.array(profile.frame["V"])
    for load in loads:
        sel = face_triangles(nodes, tris, profile, set(load["edges"]))
        if len(sel) == 0:
            raise VerificationError("A load face has no surface mesh; reduce the verification mesh size")
        p = nodes[sel[:, :3]]
        area = 0.5 * np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1)
        force = load["force"][0] * U + load["force"][1] * V
        per_mid = area / area.sum() / 3          # corner nodes carry zero, mid nodes a third
        for k in (3, 4, 5):
            np.add.at(F, sel[:, k], per_mid[:, None] * force)
    return F


def write_deck(nodes, tets, fixed_nodes, F, E, nu) -> str:
    out = ["*NODE, NSET=NALL"]
    out += [f"{i + 1}, {x:.9g}, {y:.9g}, {z:.9g}" for i, (x, y, z) in enumerate(nodes)]
    out.append("*ELEMENT, TYPE=C3D10, ELSET=EALL")
    out += [f"{i + 1}, " + ", ".join(str(n + 1) for n in el) for i, el in enumerate(tets)]
    out.append("*NSET, NSET=NFIX")
    ids = [str(n + 1) for n in fixed_nodes]
    out += [", ".join(ids[i:i + 12]) for i in range(0, len(ids), 12)]
    out += ["*MATERIAL, NAME=M", "*ELASTIC", f"{E}, {nu}", "*SOLID SECTION, ELSET=EALL, MATERIAL=M",
            "*STEP", "*STATIC", "*BOUNDARY", "NFIX, 1, 3", "*CLOAD"]
    for i, c in zip(*np.nonzero(F)):
        out.append(f"{i + 1}, {c + 1}, {F[i, c]:.10g}")
    out += ["*NODE PRINT, NSET=NALL", "U", "*EL PRINT, ELSET=EALL", "S",
            "*NODE PRINT, NSET=NFIX, TOTALS=ONLY", "RF", "*END STEP", ""]
    return "\n".join(out)


def run_ccx(deck: str, timeout: int = 900) -> str:
    """Solve a deck and return the .dat text. Uses LWD_CCX (a ccx binary) or Docker."""
    native = os.environ.get("LWD_CCX")
    with tempfile.TemporaryDirectory() as tmp:
        if native:
            (Path(tmp) / "m.inp").write_text(deck)
            r = subprocess.run([native, "m"], cwd=tmp, capture_output=True, text=True, timeout=timeout)
            dat = Path(tmp) / "m.dat"
            text, log = (dat.read_text() if dat.exists() else ""), r.stdout[-2000:]
        else:
            if not shutil.which("docker"):
                raise VerificationError("CalculiX is unavailable: install Docker or set LWD_CCX")
            cmd = ["docker", "run", "--rm", "-i", "--network", "none", CCX_IMAGE, "sh", "-c",
                   "cat > m.inp && ccx m > log 2>&1; cat m.dat 2>/dev/null; "
                   "grep -E 'ERROR' log >&2; true"]
            r = subprocess.run(cmd, input=deck.encode(), capture_output=True, timeout=timeout)
            text, log = r.stdout.decode(errors="replace"), r.stderr.decode(errors="replace")[-2000:]
    if "displacements" not in text or "total force" not in text:
        raise VerificationError(f"CalculiX produced no results: {log}")
    return text


def parse_dat(text: str, n_nodes: int):
    U = np.zeros((n_nodes, 3))
    stress, elem, total, mode = [], [], None, None
    for line in text.splitlines():
        if "displacements (" in line:
            mode = "u"
        elif "stresses (" in line:
            mode = "s"
        elif "total force (" in line:
            mode = "r"
        else:
            parts = line.split()
            if not parts:
                continue
            if mode == "u" and len(parts) == 4:
                U[int(parts[0]) - 1] = [float(v) for v in parts[1:]]
            elif mode == "s" and len(parts) >= 8:
                elem.append(int(parts[0]) - 1)
                stress.append([float(v) for v in parts[2:8]])
            elif mode == "r" and len(parts) == 3:
                total = np.array([float(v) for v in parts])
    return U, np.array(elem), np.array(stress), total


def von_mises(s):
    sx, sy, sz, sxy, sxz, syz = s.T
    return np.sqrt(0.5 * ((sx - sy) ** 2 + (sy - sz) ** 2 + (sz - sx) ** 2)
                   + 3 * (sxy ** 2 + sxz ** 2 + syz ** 2))


def analyse(solid, profile: PartProfile, setup: dict, material: dict, maxh: float,
            thickness_scale: float = 1.0) -> dict:
    """Solve the part in 3D. thickness_scale builds the 'thinner plate' comparison."""
    nodes, tets, tris = mesh_solid(solid, maxh)
    fixed_tris = face_triangles(nodes, tris, profile, set(setup["supports"]))
    if len(fixed_tris) == 0:
        raise VerificationError("Support faces were not found on the verification mesh")
    fixed = np.unique(fixed_tris)
    F = nodal_loads(nodes, tris, profile, setup["loads"])
    if thickness_scale != 1.0:
        W = np.array(profile.frame["W"])
        h = (nodes - np.array(profile.frame["origin"])) @ W
        nodes = nodes - np.outer(h * (1 - thickness_scale), W)

    text = run_ccx(write_deck(nodes, tets, fixed, F, material["E"], material["nu"]))
    U, elem, stress, reaction = parse_dat(text, len(nodes))
    vm = von_mises(stress)
    centroids = nodes[tets[elem, :4]].mean(1)
    uv, _w = local_coords(centroids, profile)
    radius = setup.get("stress_exclusion_mm") or max(3.0, setup["min_wall_mm"] / 2)
    ids = set(setup["supports"]) | {e for l in setup["loads"] for e in l["edges"]}
    dist = np.min([e.distance(uv) for e in profile.edges if e.id in ids], axis=0)
    away = dist >= radius

    applied = F.sum(0)
    # CalculiX reports the total force on the support set, including any load applied there.
    balance = float(np.linalg.norm(reaction + applied - F[fixed].sum(0)) / np.linalg.norm(applied))
    volume = _mesh_volume(nodes, tets)
    return {
        "nodes": int(len(nodes)), "elements": int(len(tets)), "maxh": maxh,
        "compliance": float((F * U).sum()),
        "max_displacement": float(np.linalg.norm(U, axis=1).max()),
        "max_von_mises_peak": float(vm.max()),
        "max_von_mises": float(vm[away].max()),
        "safety_factor": float(material["yield"] / vm[away].max()),
        "safety_factor_peak": float(material["yield"] / vm.max()),
        "stress_exclusion_mm": float(radius),
        "reaction_error": balance,
        "volume": volume,
        "mass_kg": volume * material["density"] * 1e-9,
        "mesh": {"nodes": nodes, "tris": tris[:, :3], "U": U},
    }


def _mesh_volume(nodes, tets):
    p = nodes[tets[:, :4]]
    return float(np.einsum("ei,ei->e", np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]),
                           p[:, 3] - p[:, 0]).sum() / 6)
