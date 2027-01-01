# Technology stack

Exact pins: `requirements.txt`, `requirements-dev.txt`, `requirements-ai.txt`,
`web/package-lock.json`. Licences: [DEPENDENCY_LICENSES.md](DEPENDENCY_LICENSES.md).

| Technology | Version | Used for | Why |
| --- | --- | --- | --- |
| Python | 3.12 | engine, API, worker | CAD and numerical libraries have wheels |
| NumPy / SciPy | 2.6.0 / 1.18.1 | FEM, sparse LU (`splu`), filter, distance transforms | standard, CPU only |
| build123d (Open CASCADE) | 0.15.0 | STEP in/out, booleans | Apache-2.0 wrapper with a clean API |
| netgen-mesher | 6.2.2608 | tetrahedral mesh for verification | LGPL; Gmsh was rejected (GPL) |
| CalculiX `ccx` | Debian bookworm package | independent 3D solver | mature, run as a separate program |
| contourpy | 1.4.0 | density contours | small, permissive |
| matplotlib | 3.11.2 | report and demo figures, point-in-polygon | |
| reportlab | 5.2.0 | PDF report | |
| FastAPI / Uvicorn / Pydantic | 0.170.9 / 0.58.0 / 2.14.4 | API and validation | |
| SQLite | stdlib | job and project storage | no server needed |
| React / Vite | 19 / 8 | interface and build | |
| three / @react-three/fiber / drei | 0.188 / 9 / 10 | 3D view | |
| PyTorch (optional) | 2.16.0 CPU | warm-start U-Net | only `ml/` |
| pytest, Playwright, scikit-fem | 9.2.0, 1.66.1, 13.1.0 | tests; scikit-fem is a reference solver | |
| Docker | any recent | runs CalculiX | |

Vite 8 needs Node 20.19+ or 22.12+ (developed with Node 26; older versions were not tried).
