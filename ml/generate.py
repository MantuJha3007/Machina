"""Solve synthetic problems with the physics optimizer.   python -m ml.generate --train 2400"""
import argparse
import os
import time
from multiprocessing import Pool
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")

import numpy as np  # noqa: E402

from ml import common, problems  # noqa: E402

DATA = Path(__file__).resolve().parent / "data"


def solve(job):
    family, seed = job
    try:
        simp, vf = common.make(family, seed)
        x = common.encode(simp, vf)
        r = simp.run(vf)
    except ValueError as exc:
        return job, str(exc)
    return job, (x, common.to_image(simp.model.grid, r["x"]), common.to_image(simp.model.grid, r["rho"]),
                 vf, r["compliance"], r["iterations"], r["seconds"], r["converged"])


def generate(name, families, count, first_seed, workers):
    jobs = [(list(families)[i % len(families)], first_seed + i) for i in range(count)]
    t0, rows, keys, skipped = time.time(), [], [], 0
    with Pool(workers) as pool:
        for n, (job, out) in enumerate(pool.imap_unordered(solve, jobs, chunksize=2), 1):
            if isinstance(out, str):
                skipped += 1
                continue
            rows.append(out)
            keys.append(job)
            if n % 100 == 0:
                print(f"{name}: {n}/{count} {time.time() - t0:.0f}s", flush=True)
    order = np.argsort([k[1] for k in keys])
    DATA.mkdir(exist_ok=True)
    cols = list(zip(*[rows[i] for i in order]))
    np.savez_compressed(DATA / f"{name}.npz", x=np.stack(cols[0]), design=np.stack(cols[1]),
                        rho=np.stack(cols[2]), vf=cols[3], compliance=cols[4], iterations=cols[5],
                        seconds=cols[6], converged=cols[7],
                        family=[keys[i][0] for i in order], seed=[keys[i][1] for i in order])
    print(f"{name}: {len(rows)} samples, {skipped} infeasible, {time.time() - t0:.0f}s", flush=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--train", type=int, default=2400)
    ap.add_argument("--workers", type=int, default=max(1, (os.cpu_count() or 4) - 6))
    a = ap.parse_args()
    generate("train", problems.TRAIN_FAMILIES, a.train, 0, a.workers)
