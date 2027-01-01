"""API and worker, driven in process. The run test needs CalculiX."""
import importlib
import io

import pytest
from build123d import Sphere
from fastapi.testclient import TestClient

from engine.geometry import load_step, write_step


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("LWD_DATA", str(tmp_path))
    monkeypatch.setenv("LWD_MAIL_MODE", "console")
    sent = []
    import api.mailer
    monkeypatch.setattr(api.mailer, "send_email", lambda to, subj, body: (sent.append((to, subj, body)) or "console"))
    import api.app
    importlib.reload(api.app)
    tc = TestClient(api.app.app)
    r = tc.post("/api/auth/register", json={"name": "Tester", "email": "t@example.com", "password": "password123"})
    assert r.status_code == 201
    code = sent[-1][2].split(": ", 1)[1].splitlines()[0].strip()
    assert tc.post("/api/auth/verify-email", json={"email": "t@example.com", "code": code}).status_code == 200
    return tc


def _bracket(client):
    pid = client.post("/api/projects", json={"name": "t"}).json()["id"]
    geo = client.post(f"/api/projects/{pid}/benchmark/bracket").json()
    return pid, geo


def test_health_materials_and_unknown_ids(client):
    assert client.get("/api/health").json()["ok"]
    assert "al6061t6" in client.get("/api/materials").json()
    assert client.get("/api/runs/999").status_code == 404
    assert client.post("/api/projects/999/benchmark/bracket").status_code == 404
    assert client.post("/api/projects", json={"name": ""}).status_code == 422


def test_untrusted_host_is_refused(client):
    assert client.get("/api/health", headers={"host": "evil.example"}).status_code == 400


def test_upload_valid_and_invalid_step(client, tmp_path):
    pid, _ = _bracket(client)
    up = lambda name, data: client.post(f"/api/projects/{pid}/geometry", files={"file": (name, io.BytesIO(data))})
    assert up("a.step", b"not a step").status_code == 422
    write_step(Sphere(5), tmp_path / "s.step")
    r = up("s.step", (tmp_path / "s.step").read_bytes())
    assert r.status_code == 422 and "constant-thickness" in r.json()["detail"]
    import benchmarks.run  # noqa: F401  (path setup)
    from engine import benchmarks as parts
    write_step(parts.bracket(), tmp_path / "b.step")
    r = up("../../evil.step", (tmp_path / "b.step").read_bytes())
    assert r.status_code == 201 and r.json()["name"] == "evil.step"
    assert len(r.json()["profile"]["edges"]) == 10


@pytest.mark.parametrize("change, message", [
    ({"material": "cheese"}, "material"),
    ({"supports": []}, "support"),
    ({"supports": [99]}, "does not exist"),
    ({"volume_fraction": 0.3, "keep_solid": [{"type": "rect", "u0": 0, "u1": 100, "v0": 0, "v1": 100}]}, "Volume fraction"),
    ({"volume_fraction": 2}, "volume_fraction"),
    ({"element_size_mm": 0.2, "max_displacement_mm": -1}, "max_displacement_mm"),
])
def test_invalid_setups_are_rejected_with_a_reason(client, change, message):
    pid, geo = _bracket(client)
    r = client.put(f"/api/projects/{pid}/setup",
                   json={"geometry_id": geo["id"], "settings": {**geo["default_setup"], **change}})
    assert r.status_code == 422 and message.lower() in str(r.json()["detail"]).lower()


def test_cancel_queued_run(client):
    pid, geo = _bracket(client)
    sid = client.put(f"/api/projects/{pid}/setup",
                     json={"geometry_id": geo["id"], "settings": geo["default_setup"]}).json()["id"]
    rid = client.post(f"/api/projects/{pid}/runs", json={"setup_id": sid, "mode": "optimize"}).json()["id"]
    client.post(f"/api/runs/{rid}/cancel")
    assert client.get(f"/api/runs/{rid}").json()["status"] == "cancelled"
    assert client.get(f"/api/runs/{rid}/exports/step").status_code == 404


@pytest.mark.ccx
def test_full_run_through_api_and_worker(client, tmp_path):
    from worker import main as worker
    pid, geo = _bracket(client)
    sid = client.put(f"/api/projects/{pid}/setup",
                     json={"geometry_id": geo["id"], "settings": geo["default_setup"]}).json()["id"]
    rid = client.post(f"/api/projects/{pid}/runs", json={"setup_id": sid, "mode": "optimize"}).json()["id"]
    worker.execute(worker.claim())
    run = client.get(f"/api/runs/{rid}").json()
    assert run["status"] == "done", run["error"]
    assert run["result"]["status"]["label"] == "Independently verified"
    n = len(client.get(f"/api/runs/{rid}/fields/optimized").json()["density"])
    assert n == len(client.get(f"/api/runs/{rid}/grid").json()["centres"])
    assert client.get(f"/api/runs/{rid}/mesh/optimized").json()["indices"]
    pdf = client.get(f"/api/runs/{rid}/exports/pdf")
    assert pdf.content.startswith(b"%PDF")
    (tmp_path / "dl.step").write_bytes(client.get(f"/api/runs/{rid}/exports/step").content)
    assert load_step(tmp_path / "dl.step")[0].volume == pytest.approx(run["result"]["rebuild"]["volume"], rel=1e-3)
    assert "done" in client.get(f"/api/runs/{rid}/events").text
