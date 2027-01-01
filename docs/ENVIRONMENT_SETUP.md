# Environment setup

Tested on Windows 11 only. Linux and macOS are untested.

| Need | Version | Check |
| --- | --- | --- |
| Python | 3.12 | `python --version` |
| Node.js | 20.19+ or 22.12+ (26 tested) | `node --version` |
| Docker Desktop (running) | recent | `docker info` |
| Git | any | `git --version` |
| Microsoft Edge or Chrome | | for the browser test |

From the repository root:

```powershell
git config core.longpaths true
```
```powershell
python -m venv .venv
```
```powershell
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```
```powershell
npm ci --prefix web
```
```powershell
npm run build --prefix web
```
```powershell
docker build -t lwd-ccx -f infra/ccx.Dockerfile infra
```

Optional AI code (not needed for anything else):
```powershell
.venv\Scripts\python.exe -m pip install -r requirements-ai.txt --index-url https://download.pytorch.org/whl/cpu
```

## Environment variables
| Name | Default | Meaning |
| --- | --- | --- |
| `LWD_PORT` | 8000 | server port for `run_app.py` |
| `LWD_DATA` | `data/app` | database and results folder |
| `LWD_CCX` | unset | path to a native `ccx` binary instead of Docker |
| `LWD_CCX_IMAGE` | `lwd-ccx` | Docker image name |
| `LWD_SHOTS` | unset | folder for browser-test screenshots |
| `LWD_MAIL_MODE` | `console` | `console` (prints OTPs) or `gmail` (Gmail REST API) |
| `GOOGLE_CLIENT_ID` | unset | Google OAuth client ID (for Login with Google and Gmail API) |
| `GOOGLE_CLIENT_SECRET` | unset | Google OAuth client secret |
| `GOOGLE_REFRESH_TOKEN` | unset | OAuth refresh token with `gmail.send` scope (Gmail API only) |
| `GMAIL_SENDER` | unset | sender Gmail address (Gmail API only) |
| `GOOGLE_REDIRECT_URI` | `http://127.0.0.1:8000/api/auth/google/callback` | callback URL for Google Sign-In |
| `LWD_SESSION_DAYS` | 7 | session cookie lifetime in days |
| `LWD_COOKIE_SECURE` | 0 | set `1` only behind HTTPS/TLS |

Copy `.env.example` to `.env` to configure these locally (`run_app.py` loads `.env` without overriding
already-exported environment variables). Never commit `.env`.

No secrets or accounts are needed. If a virtual environment path is very long, Windows path limits
can break the CAD packages; use a short path such as `C:\venvs\lwd`.
