"""HTTP API. Local, single user: bind to 127.0.0.1 only (there is no login)."""
import asyncio
import hashlib
import json
import shutil
import subprocess
import uuid
from pathlib import Path

import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from engine import benchmarks, pipeline
from engine.geometry import MAX_STEP_BYTES, GeometryError, load_step, write_step
from engine.materials import MATERIALS
from engine.topopt import Simp
from engine.verify import CCX_IMAGE

from . import store

app = FastAPI(title="Lightweight design API", version="0.1.0")
# Blocks DNS-rebinding attacks on the local server.
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"])
store.init()


class Load(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    edges: list[int] = Field(min_length=1)
    force: tuple[float, float]


class Region(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    type: str
    u: float | None = None
    v: float | None = None
    r: float | None = None
    u0: float | None = None
    u1: float | None = None
    v0: float | None = None
    v1: float | None = None


class Settings(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    material: str
    supports: list[int]
    loads: list[Load]
    volume_fraction: float
    max_displacement_mm: float
    safety_factor: float
    min_wall_mm: float
    tool_diameter_mm: float
    min_radius_mm: float
    element_size_mm: float
    keep_solid: list[Region] = []
    keep_void: list[Region] = []


class SetupIn(BaseModel):
    geometry_id: int
    settings: Settings


class ProjectIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)


class RunIn(BaseModel):
    setup_id: int
    mode: str = Field(pattern="^(baseline|optimize|search|optimize_ai)$")


def _need(table, ident):
    row = store.get(table, ident)
    if not row:
        raise HTTPException(404, f"{table[:-1].capitalize()} {ident} not found")
    return row


def ai_available() -> bool:
    return (store.ROOT / "ml" / "model" / "warmstart.pt").is_file()


@app.get("/api/health")
def health():
    ready = False
    if shutil.which("docker"):
        try:
            ready = subprocess.run(["docker", "image", "inspect", CCX_IMAGE], capture_output=True,
                                   timeout=20).returncode == 0
        except subprocess.TimeoutExpired:
            ready = False
    return {"ok": True, "calculix": ready, "ai_model": ai_available()}


@app.get("/api/materials")
def materials():
    return MATERIALS


@app.get("/api/benchmarks")
def list_benchmarks():
    return list(benchmarks.BENCHMARKS)


@app.get("/api/projects")
def projects():
    with store.db() as con:
        return [dict(r) for r in con.execute("SELECT * FROM projects ORDER BY id DESC")]


@app.post("/api/projects", status_code=201)
def create_project(body: ProjectIn):
    return {"id": store.insert("projects", name=body.name)}


def _register(project_id, name, path: Path, profile, default=None):
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    gid = store.insert("geometries", project_id=project_id, name=name, path=str(path), sha256=digest,
                       profile=profile.to_json())
    return {"id": gid, "name": name, "sha256": digest, "profile": profile.to_json(),
            "default_setup": default}


def _new_path() -> Path:
    d = store.data_dir() / "geometry"
    d.mkdir(exist_ok=True)
    return d / f"{uuid.uuid4().hex}.step"


@app.post("/api/projects/{project_id}/benchmark/{name}", status_code=201)
def add_benchmark(project_id: int, name: str):
    _need("projects", project_id)
    if name not in benchmarks.BENCHMARKS:
        raise HTTPException(404, "Unknown benchmark")
    solid, profile, setup = benchmarks.build(name)
    path = _new_path()
    write_step(solid, path)
    return _register(project_id, name, path, profile, setup)


@app.post("/api/projects/{project_id}/geometry", status_code=201)
def upload_geometry(project_id: int, file: UploadFile = File(...)):
    _need("projects", project_id)
    data = file.file.read(MAX_STEP_BYTES + 1)
    if len(data) > MAX_STEP_BYTES:
        raise HTTPException(413, "STEP file is larger than 20 MB")
    path = _new_path()          # the client's file name is never used as a path
    path.write_bytes(data)
    try:
        _solid, profile = load_step(path)
    except GeometryError as exc:
        path.unlink(missing_ok=True)
        raise HTTPException(422, str(exc)) from exc
    name = Path(file.filename or "part").name[:80]
    return _register(project_id, name, path, profile)


@app.put("/api/projects/{project_id}/setup")
def save_setup(project_id: int, body: SetupIn):
    """Validate completely (mesh, supports, keep regions, volume) before saving."""
    geo = _need("geometries", body.geometry_id)
    if geo["project_id"] != project_id:
        raise HTTPException(404, "Geometry is not part of this project")
    settings = body.settings.model_dump(exclude_none=True)
    try:
        _solid, profile = load_step(geo["path"])
        pipeline.validate_setup(settings, profile)
        grid, model, mat = pipeline.build_model(profile, settings)
        solid, void = pipeline.keep_regions(grid, model, settings)
        Simp(model, mat["E"], pipeline.filter_radius(settings), solid, void)
        kept, removable = solid.sum() / grid.ne, 1 - (void & ~solid).sum() / grid.ne
        if not kept * 1.02 < settings["volume_fraction"] < removable:
            raise ValueError(f"Volume fraction must be between {kept * 1.02:.2f} and {removable:.2f} "
                             "for these keep regions")
    except (ValueError, KeyError) as exc:
        raise HTTPException(422, str(exc)) from exc
    sid = store.insert("setups", geometry_id=geo["id"], settings=settings)
    return {"id": sid, "elements": grid.ne, "keep_solid_fraction": float(solid.mean())}


@app.post("/api/projects/{project_id}/runs", status_code=202)
def start_run(project_id: int, body: RunIn):
    setup = _need("setups", body.setup_id)
    if store.get("geometries", setup["geometry_id"])["project_id"] != project_id:
        raise HTTPException(404, "Setup is not part of this project")
    if body.mode == "optimize_ai" and not ai_available():
        raise HTTPException(409, "No trained warm-start model is installed")
    return {"id": store.insert("runs", setup_id=body.setup_id, mode=body.mode, status="queued",
                               stage="queued")}


def _run_view(run):
    out = {k: run[k] for k in ("id", "setup_id", "mode", "status", "stage", "error", "created", "finished")}
    out["progress"] = json.loads(run["progress"]) if run["progress"] else None
    return out


@app.get("/api/runs")
def list_runs():
    with store.db() as con:
        rows = con.execute("SELECT r.id, r.mode, r.status, r.created, g.name AS geometry FROM runs r "
                           "JOIN setups s ON s.id=r.setup_id JOIN geometries g ON g.id=s.geometry_id "
                           "ORDER BY r.id DESC LIMIT 30")
        return [dict(r) for r in rows]


@app.get("/api/runs/{run_id}/setup")
def run_setup(run_id: int):
    """Everything needed to reopen a run in the interface."""
    setup = store.get("setups", _need("runs", run_id)["setup_id"])
    geo = store.get("geometries", setup["geometry_id"])
    return {"settings": json.loads(setup["settings"]),
            "geometry": {"id": geo["id"], "name": geo["name"], "project_id": geo["project_id"],
                         "profile": json.loads(geo["profile"])}}


@app.get("/api/runs/{run_id}")
def get_run(run_id: int):
    run = _need("runs", run_id)
    out = _run_view(run)
    result = store.run_dir(run_id) / "result.json"
    if run["status"] == "done" and result.is_file():
        out["result"] = json.loads(result.read_text())
    return out


@app.get("/api/runs/{run_id}/events")
async def events(run_id: int):
    _need("runs", run_id)

    async def stream():
        previous = None
        while True:
            view = json.dumps(_run_view(store.get("runs", run_id)))
            if view != previous:
                previous = view
                yield f"data: {view}\n\n"
            if json.loads(view)["status"] in ("done", "failed", "cancelled"):
                return
            await asyncio.sleep(0.5)

    return StreamingResponse(stream(), media_type="text/event-stream")


@app.post("/api/runs/{run_id}/cancel")
def cancel(run_id: int):
    _need("runs", run_id)
    with store.db() as con:
        con.execute("UPDATE runs SET status='cancelled', cancel=1 WHERE id=? AND status='queued'", (run_id,))
        con.execute("UPDATE runs SET cancel=1 WHERE id=? AND status='running'", (run_id,))
    return {"ok": True}


def _round(a, n=5):
    return np.round(np.asarray(a, float), n).tolist()


@app.get("/api/runs/{run_id}/fields/{state}")
def fields(run_id: int, state: str):
    _need("runs", run_id)
    d = store.run_dir(run_id)
    if state == "live":
        f = d / "live_density.npy"
        if not f.is_file():
            raise HTTPException(404, "No live density yet")
        return {"density": _round(np.load(f), 3)}
    if state not in ("baseline", "optimized"):
        raise HTTPException(404, "Unknown field set")
    f = d / f"fields_{state}.npz"
    if not f.is_file():
        raise HTTPException(404, "Not available for this run")
    z = np.load(f)
    return {"centres": _round(z["centres"], 3), "h": float(z["h"]),
            **{k: _round(z[k]) for k in ("density", "displacement", "von_mises", "strain", "energy")}}


@app.get("/api/runs/{run_id}/grid")
def grid_of_run(run_id: int):
    run = _need("runs", run_id)
    setup = store.get("setups", run["setup_id"])
    geo = store.get("geometries", setup["geometry_id"])
    _solid, profile = load_step(geo["path"])
    grid, _m, _mat = pipeline.build_model(profile, json.loads(setup["settings"]))
    return {"centres": _round(grid.centres, 3), "h": grid.h}


@app.get("/api/runs/{run_id}/mesh/{which}")
def mesh(run_id: int, which: str):
    """Surface of the verification mesh with CalculiX displacements."""
    _need("runs", run_id)
    f = store.run_dir(run_id) / f"mesh_{which}.npz"
    if which not in ("original", "optimized") or not f.is_file():
        raise HTTPException(404, "Mesh not available")
    z = np.load(f)
    used, tris = np.unique(z["tris"], return_inverse=True)
    return {"positions": _round(z["nodes"][used].ravel(), 3), "indices": tris.ravel().tolist(),
            "displacement": _round(z["U"][used].ravel(), 6)}


EXPORTS = {"step": ("optimized.step", "application/step"), "stl": ("optimized.stl", "model/stl"),
           "pdf": ("report.pdf", "application/pdf")}


@app.get("/api/runs/{run_id}/exports/{fmt}")
def export(run_id: int, fmt: str):
    run = _need("runs", run_id)
    if fmt not in EXPORTS:
        raise HTTPException(404, "Unknown export format")
    name, media = EXPORTS[fmt]
    path = store.run_dir(run_id) / name
    if run["status"] != "done" or not path.is_file():
        raise HTTPException(404, "Not available for this run")
    return FileResponse(path, media_type=media, filename=f"run{run_id}_{name}")


_out = store.ROOT / "web" / "out"
_dist = _out if _out.is_dir() else store.ROOT / "web" / "dist"
if _dist.is_dir():
    app.mount("/", StaticFiles(directory=_dist, html=True), name="web")
