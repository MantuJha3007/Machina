"""Small U-Net: problem images -> optimizer design variables."""
import torch
from torch import nn

from .common import CHANNELS


def _block(i, o):
    return nn.Sequential(nn.Conv2d(i, o, 3, padding=1), nn.GroupNorm(8, o), nn.SiLU(),
                         nn.Conv2d(o, o, 3, padding=1), nn.GroupNorm(8, o), nn.SiLU())


class UNet(nn.Module):
    def __init__(self, base=24):
        super().__init__()
        c = [base, base * 2, base * 4, base * 4]
        self.down = nn.ModuleList([_block(CHANNELS, c[0]), _block(c[0], c[1]), _block(c[1], c[2]),
                                   _block(c[2], c[3])])
        self.up = nn.ModuleList([_block(c[3] + c[2], c[2]), _block(c[2] + c[1], c[1]),
                                 _block(c[1] + c[0], c[0])])
        self.head = nn.Conv2d(c[0], 1, 1)
        self.pool = nn.MaxPool2d(2)

    def forward(self, x):
        skips = []
        for i, block in enumerate(self.down):
            x = block(x if i == 0 else self.pool(x))
            skips.append(x)
        for block, skip in zip(self.up, skips[-2::-1]):
            x = nn.functional.interpolate(x, scale_factor=2, mode="nearest")
            x = block(torch.cat([x, skip], 1))
        return self.head(x)[:, 0]
