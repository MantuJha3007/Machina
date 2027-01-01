"""Inference: a starting design for the optimizer. Never a result by itself."""
from functools import lru_cache

import numpy as np
import torch

from engine import pipeline
from engine.geometry import extract_profile
from engine.topopt import Simp

from .common import encode, from_image
from .model import UNet
from .train import MODEL_DIR

DISAGREEMENT_LIMIT = 0.12      # mean ensemble std above this: fall back to a cold start


@lru_cache(maxsize=1)
def load_ensemble():
    ckpt = torch.load(MODEL_DIR / "warmstart.pt", map_location="cpu", weights_only=True)
    nets = []
    for state in ckpt["states"]:
        net = UNet()
        net.load_state_dict(state)
        nets.append(net.eval())
    return nets


def predict(image: np.ndarray):
    """Return (mean prediction image, mean disagreement over the part)."""
    with torch.no_grad():
        x = torch.from_numpy(image[None])
        p = torch.stack([torch.sigmoid(net(x))[0] for net in load_ensemble()])
    mask = torch.from_numpy(image[0]) > 0
    return p.mean(0).numpy(), float(p.std(0, unbiased=False)[mask].mean())


def initial_design(solid, settings):
    """Warm start for an application part, or None when the models disagree too much."""
    profile = extract_profile(solid)
    grid, model, mat = pipeline.build_model(profile, settings)
    keep, void = pipeline.keep_regions(grid, model, settings)
    simp = Simp(model, mat["E"], pipeline.filter_radius(settings), keep, void)
    img, spread = predict(encode(simp, settings["volume_fraction"]))
    if spread > DISAGREEMENT_LIMIT:
        return None
    return from_image(grid, img)
