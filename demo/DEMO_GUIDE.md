# How to show the project

## In one sentence

"You give it a flat metal part, where it is held and what pushes on it; it removes the material
that is not needed, then a second solver checks the lighter part."

## What was made

- A web app: load a sample or your own STEP file, choose material, fixed faces, loads and limits.
- A topology optimizer written for this project (SIMP method).
- Rebuild of the result as a CAD part, with STEP and STL download.
- An independent check with CalculiX, plus manufacturing checks (wall, slot, corner radius).
- Side-by-side comparison, stress and displacement views, PDF report.

## Four demos

| Figure | Part | Mass | Max displacement (limit) | Result |
| --- | --- | --- | --- | --- |
| [1_wall_bracket.png](1_wall_bracket.png) | Wall bracket, 2000 N | 243 to 98 g (60%) | 0.187 mm (0.2) | passes |
| [2_robot_link.png](2_robot_link.png) | Robot arm link, 800 N | 200 to 111 g (44%) | 0.132 mm (0.2) | passes |
| [3_two_foot_beam.png](3_two_foot_beam.png) | Beam on two feet, 3000 N | 160 to 64 g (60%) | 0.041 mm (0.2) | passes |
| [4_cantilever.png](4_cantilever.png) | Slender cantilever, 100 N | 108 to 56 g (48%) | 1.001 mm (1.5) | **fails** wall width |

Demo 4 is worth showing: the app catches its own weak result instead of calling it a success.

## Live demo (about 5 minutes)

Start Docker, run `python run_app.py` with the project's Python, open http://localhost:8000.

1. Click **Wall bracket**. Point at the blue fixed holes and the orange load.
2. Click **Optimize and verify**. While material disappears (2 to 3 minutes), explain the sentence above.
3. Open **Compare**: original on the left, lighter part on the right.
4. Point at the table: the lighter part against a thinner plate of the same mass
   (0.187 mm against 0.234 mm, so shaping beats thinning).
5. Click **Download STEP** to show it goes back into CAD.

### Using your own file

Upload `3_two_foot_beam_input.step`. Fix face 0 and face 8 (the two feet). Make face 4 (top pad)
a load with Fx 0, Fy -3000. Set volume 0.4, max displacement 0.2, then **Optimize and verify**.

## If someone asks

- **Is it ready for real parts?** No. It is a prototype; nothing has been tested physically.
- **What can't it do?** Only flat constant-thickness parts loaded in their own plane. No buckling,
  fatigue or vibration.
- **Where is the AI?** The code for an AI warm start exists, but the model was not trained, so make
  no AI claim.

Figures come from `python demo/make_demos.py`. Safety-factor values shift slightly between runs
because the 3D mesh is not identical each time.
