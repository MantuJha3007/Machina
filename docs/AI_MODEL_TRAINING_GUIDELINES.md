# Model training guidelines

## Model and configuration (as coded)
U-Net, channels 24/48/96/96, nearest-neighbour upsampling, sigmoid output. Loss: binary cross
entropy against optimizer design variables, averaged over part cells. AdamW (lr 2e-3, weight decay
1e-4) with OneCycle (max 3e-3), batch 32, 24 epochs, 3 ensemble members (seeds 0,1,2), best
validation epoch kept. The blueprint proposed 5 members.

## Commands
```powershell
pip install -r requirements-ai.txt --index-url https://download.pytorch.org/whl/cpu
```
```powershell
python -m ml.generate --train 2400 --workers 12
```
```powershell
python -m ml.train --epochs 24 --members 3
```
```powershell
python -m ml.evaluate --per-family 20
```
The owner has said smaller runs are preferred ("no need for such a big number") and then chose to
skip the AI test. **Ask before starting any training run.**

## Hardware
CPU only. No GPU required. Training time has not been measured.

## Reproducibility and versioning (required, not implemented)
Store in the checkpoint: model version `ws-MAJOR.MINOR`, git commit, dataset version, arguments,
seeds, torch version, date. Keep every evaluated checkpoint outside git with its SHA-256 in
[AI_EXPERIMENT_LOG.md](AI_EXPERIMENT_LOG.md). Set `torch.use_deterministic_algorithms(True)` or
record that runs are not bit-identical. Never overwrite a released `warmstart.pt` silently.

## Before release
Pass [AI_ACCEPTANCE_CRITERIA.md](AI_ACCEPTANCE_CRITERIA.md), fill
[AI_MODEL_CARD.md](AI_MODEL_CARD.md), and record the model version in every result.
