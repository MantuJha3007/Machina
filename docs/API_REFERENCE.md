# API reference

Source of truth: `api/app.py` and `api/auth.py`. Base URL `http://127.0.0.1:8000`. Interactive
schema at `/docs` while running. Session-cookie auth (`lwd_session`, HttpOnly, SameSite=Lax) protects
all `/api/projects*` and `/api/runs*` routes, scoped to the owning user. Mail delivery uses
`LWD_MAIL_MODE=console` (default dev mode) or `gmail` (Gmail REST API OAuth2 refresh token).
Host header allow-list (`127.0.0.1`, `localhost`, `testserver`; other hosts get 400).

Auth endpoints: `POST /api/auth/register`, `POST /api/auth/verify-email`,
`POST /api/auth/resend-code`, `POST /api/auth/login`, `POST /api/auth/logout`,
`GET /api/auth/me`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`,
`GET /api/auth/google/start`, `GET /api/auth/google/callback`.

Errors: JSON `{"detail": ...}`. 404 unknown id or unavailable file, 409 AI model not installed,
413 file too large, 422 invalid input (`detail` is a string, or a list for schema errors).

| Method and path | Request | Response |
| --- | --- | --- |
| GET `/api/health` | | `{ok, calculix, ai_model}`; `calculix` only checks for the Docker image |
| GET `/api/materials` | | `{key: {name,E,nu,density,yield,source}}` |
| GET `/api/benchmarks` | | `["cantilever","bracket","robot_link"]` |
| GET `/api/projects` | | `[{id,name,created}]` |
| POST `/api/projects` | `{name}` (1-100 chars) | 201 `{id}` |
| POST `/api/projects/{pid}/benchmark/{name}` | | 201 geometry (below) with `default_setup` |
| POST `/api/projects/{pid}/geometry` | multipart `file` (STEP, <= 20 MB) | 201 geometry, `default_setup: null` |
| PUT `/api/projects/{pid}/setup` | `{geometry_id, settings}` | `{id, elements, keep_solid_fraction}` |
| POST `/api/projects/{pid}/runs` | `{setup_id, mode}` | 202 `{id}` |
| GET `/api/runs` | | last 30: `[{id,mode,status,created,geometry}]` |
| GET `/api/runs/{id}` | | `{id,setup_id,mode,status,stage,error,created,finished,progress, result?}` |
| GET `/api/runs/{id}/setup` | | `{settings, geometry:{id,name,project_id,profile}}` |
| GET `/api/runs/{id}/events` | | Server-sent events of the run view (unused by the UI) |
| POST `/api/runs/{id}/cancel` | | `{ok:true}` |
| GET `/api/runs/{id}/fields/{baseline\|optimized}` | | `{centres,h,density,displacement,von_mises,strain,energy}` |
| GET `/api/runs/{id}/fields/live` | | `{density}` |
| GET `/api/runs/{id}/grid` | | `{centres,h}` |
| GET `/api/runs/{id}/mesh/{original\|optimized}` | | `{positions,indices,displacement}` (global CAD coordinates) |
| GET `/api/runs/{id}/exports/{step\|stl\|pdf}` | | file download; only when `done` |

Geometry object: `{id, name, sha256, profile:{loops, edges:[{id,kind,loop,points,center,radius,length}], thickness, bounds, area}, default_setup}`.

## Settings object

Unknown keys are rejected.

| Key | Range / meaning |
| --- | --- |
| `material` | key from `/api/materials` |
| `supports` | edge ids, fully fixed |
| `loads` | `[{edges:[id], force:[Fx,Fy]}]` N, total per load, in the part's local (u, v) frame |
| `volume_fraction` | 0.05-0.95, fraction of the whole part to keep |
| `max_displacement_mm` | 1e-4 to 1000 |
| `safety_factor` | 1-20, on yield |
| `min_wall_mm` | 0.5-100 |
| `tool_diameter_mm` | 0.1-100 |
| `min_radius_mm` | 0.1-50 |
| `element_size_mm` | 0.2-20 (grid limit 200,000 cells) |
| `keep_solid`, `keep_void` | `{type:"circle",u,v,r}` or `{type:"rect",u0,v0,u1,v1}` |

The engine also reads `keep_margin_mm`, `filter_radius_mm`, `robust`, `boundary_padding`,
`verify_mesh_mm`, `stress_exclusion_mm`; the API does **not** accept these.

## result (in `GET /api/runs/{id}`)

`mode, setup, material, grid{elements,h}, original{predicted_2d, verified}, versions, seconds`, and
for optimized runs `optimization{compliance,iterations,converged,volume_fraction,seconds,history,filter_radius_mm,gray_fraction}, rebuild{pieces,valid,volume,faces,connected,small_holes_filled}, optimized{verified,coarse}, thinned_plate{verified,thickness_mm}, mass_saving, limits[], checks[], status{label,failed}`.
`search` adds `search{trials, found_passing_design}`; `optimize_ai` adds `warm_start{used}`.
A `verified` block: `nodes, elements, maxh, compliance, max_displacement, max_von_mises, max_von_mises_peak, safety_factor, safety_factor_peak, stress_exclusion_mm, reaction_error, volume, mass_kg`.
