"""Job worker: one process, one job at a time.   python -m worker.main"""
import json
import time
import traceback

from api import store
from engine import pipeline
from engine.fea import ModelError
from engine.geometry import GeometryError, load_step
from engine.report import write_report
from engine.topopt import Cancelled
from engine.verify import VerificationError

POLL_S = 0.7
USER_ERRORS = (ModelError, GeometryError, VerificationError, ValueError)


def claim():
    with store.db() as con:
        con.execute("BEGIN IMMEDIATE")
        row = con.execute("SELECT * FROM runs WHERE status='queued' ORDER BY id LIMIT 1").fetchone()
        if row:
            con.execute("UPDATE runs SET status='running' WHERE id=?", (row["id"],))
    return dict(row) if row else None


def _update(run_id, **fields):
    with store.db() as con:
        con.execute(f"UPDATE runs SET {', '.join(k + '=?' for k in fields)} WHERE id=?",
                    [*fields.values(), run_id])


def execute(job):
    run_id = job["id"]
    setup_row = store.get("setups", job["setup_id"])
    geo = store.get("geometries", setup_row["geometry_id"])
    settings = json.loads(setup_row["settings"])
    outdir = store.run_dir(run_id)
    last = [0.0]

    def progress(stage, data=None):
        now = time.time()
        if data is None or stage == "trial" or now - last[0] > 0.5:
            last[0] = now
            with store.db() as con:
                if con.execute("SELECT cancel FROM runs WHERE id=?", (run_id,)).fetchone()[0]:
                    raise Cancelled()
            fields = {"stage": stage}
            if data is not None:
                fields["progress"] = json.dumps(data)
            _update(run_id, **fields)
        return True

    try:
        solid, _profile = load_step(geo["path"])
        x0 = None
        if job["mode"] == "search":
            result = pipeline.run_search(solid, settings, outdir, progress)
        elif job["mode"] == "optimize_ai":
            from ml.warmstart import initial_design
            x0 = initial_design(solid, settings)
            result = pipeline.run(solid, settings, outdir, progress, x0=x0)
            result["warm_start"] = {"used": x0 is not None}      # False: models disagreed, cold start
            (outdir / "result.json").write_text(json.dumps(result, indent=1))
        else:
            result = pipeline.run(solid, settings, outdir, progress, mode=job["mode"])
        progress("report")
        write_report(outdir, result, f"{geo['name']} - run {run_id}")
        _update(run_id, status="done", stage="done", finished=time.time())
    except Cancelled:
        _update(run_id, status="cancelled", finished=time.time())
    except USER_ERRORS as exc:
        _update(run_id, status="failed", error=str(exc), finished=time.time())
    except Exception:
        traceback.print_exc()
        _update(run_id, status="failed", finished=time.time(),
                error="Internal error; see the worker log: " + traceback.format_exc(limit=1)[-300:])


def main():
    store.init()
    with store.db() as con:
        con.execute("UPDATE runs SET status='failed', error='Interrupted: the worker stopped' "
                    "WHERE status='running'")
    print("worker ready", flush=True)
    while True:
        job = claim()
        if job:
            print(f"run {job['id']} ({job['mode']}) started", flush=True)
            execute(job)
            print(f"run {job['id']} finished", flush=True)
        else:
            time.sleep(POLL_S)


if __name__ == "__main__":
    main()
