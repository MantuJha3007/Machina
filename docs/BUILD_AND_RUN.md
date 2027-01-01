# Build and run

## Normal (built interface, API and worker)
```powershell
.venv\Scripts\python.exe run_app.py
```
Open http://127.0.0.1:8000. Stop with Ctrl+C. Rebuild the interface after editing `web/src`:
```powershell
npm run build --prefix web
```

## Development (three terminals)
```powershell
.venv\Scripts\python.exe -m uvicorn api.app:app --host 127.0.0.1 --port 8000 --reload
```
```powershell
.venv\Scripts\python.exe -m worker.main
```
```powershell
npm run dev --prefix web
```
Open the address Vite prints (normally http://localhost:5173); it proxies `/api` to port 8000. Run
only one worker per data folder. Restart the worker after engine changes (it does not reload).

## Other commands
```powershell
.venv\Scripts\python.exe -m benchmarks.run
```
```powershell
.venv\Scripts\python.exe demo/make_demos.py
```
```powershell
.venv\Scripts\python.exe scripts/licenses.py
```
`benchmarks.run` rewrites `benchmarks/RESULTS.md`; `make_demos.py` rewrites the demo figures.
