"""Train an ensemble of U-Nets on the generated data.   python -m ml.train"""
import argparse
import json
import time
from pathlib import Path

import numpy as np
import torch

from .generate import DATA
from .model import UNet

MODEL_DIR = Path(__file__).resolve().parent / "model"


def flip(x, y):
    """Mirror top-bottom; the vertical force channel changes sign."""
    x = torch.flip(x, [2]).clone()
    x[:, 4] = -x[:, 4]
    return x, torch.flip(y, [1])


def loss_fn(logit, target, mask):
    bce = torch.nn.functional.binary_cross_entropy_with_logits(logit, target, reduction="none")
    return (bce * mask).sum() / mask.sum()


def train_one(seed, x, y, xv, yv, epochs, batch=32):
    torch.manual_seed(seed)
    net = UNet()
    opt = torch.optim.AdamW(net.parameters(), lr=2e-3, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, 3e-3, total_steps=epochs * (len(x) // batch))
    gen = torch.Generator().manual_seed(seed)
    best, best_state, curve = 1e9, None, []
    for epoch in range(epochs):
        t0, total = time.time(), 0.0
        net.train()
        order = torch.randperm(len(x), generator=gen)
        for s in range(len(x) // batch):
            idx = order[s * batch:(s + 1) * batch]
            xb, yb = x[idx], y[idx]
            if torch.rand(1, generator=gen) < 0.5:
                xb, yb = flip(xb, yb)
            opt.zero_grad()
            loss = loss_fn(net(xb), yb, xb[:, 0])
            loss.backward()
            opt.step()
            sched.step()
            total += loss.item()
        net.eval()
        with torch.no_grad():
            pred = torch.cat([net(xv[i:i + 64]) for i in range(0, len(xv), 64)])
            val = loss_fn(pred, yv, xv[:, 0]).item()
            mae = (((torch.sigmoid(pred) - yv).abs() * xv[:, 0]).sum() / xv[:, 0].sum()).item()
        curve.append({"epoch": epoch + 1, "train": total / (len(x) // batch), "val": val, "val_mae": mae})
        print(f"model {seed} epoch {epoch + 1}/{epochs} train {curve[-1]['train']:.4f} "
              f"val {val:.4f} mae {mae:.4f} {time.time() - t0:.0f}s", flush=True)
        if val < best:
            best, best_state = val, {k: v.clone() for k, v in net.state_dict().items()}
    return best_state, curve


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=24)
    ap.add_argument("--members", type=int, default=3)
    a = ap.parse_args()
    d = np.load(DATA / "train.npz")
    x, y = torch.from_numpy(d["x"]), torch.from_numpy(d["design"])
    n_val = len(x) // 10
    perm = torch.randperm(len(x), generator=torch.Generator().manual_seed(0))
    val, tr = perm[:n_val], perm[n_val:]
    states, curves = [], []
    for seed in range(a.members):
        state, curve = train_one(seed, x[tr], y[tr], x[val], y[val], a.epochs)
        states.append(state)
        curves.append(curve)
    MODEL_DIR.mkdir(exist_ok=True)
    torch.save({"states": states, "train_index": tr, "samples": len(x)}, MODEL_DIR / "warmstart.pt")
    (MODEL_DIR / "training_curves.json").write_text(json.dumps(curves))


if __name__ == "__main__":
    main()
