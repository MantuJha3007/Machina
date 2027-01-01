"""Clicks through the real interface in a real browser (installed Microsoft Edge or Chrome).

Set LWD_SHOTS=docs/screenshots to save screenshots while testing.
"""
import os
import re
from pathlib import Path

import build123d as bd
import pytest

sync_api = pytest.importorskip("playwright.sync_api")
expect = sync_api.expect

pytestmark = pytest.mark.ccx
LONG = 600_000


@pytest.fixture
def page():
    with sync_api.sync_playwright() as p:
        browser = None
        for channel in ("msedge", "chrome", None):
            try:
                browser = p.chromium.launch(channel=channel, args=["--enable-unsafe-swiftshader"])
                break
            except Exception:  # noqa: BLE001
                continue
        if browser is None:
            pytest.skip("no Edge, Chrome or Playwright Chromium available")
        pg = browser.new_page(viewport={"width": 1440, "height": 900}, accept_downloads=True)
        yield pg
        browser.close()


def shot(page, name):
    folder = os.environ.get("LWD_SHOTS")
    if folder:
        Path(folder).mkdir(parents=True, exist_ok=True)
        page.wait_for_timeout(700)
        page.screenshot(path=str(Path(folder) / f"{name}.png"))


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def test_full_workflow_in_the_browser(live_server, test_user, page, tmp_path):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(live_server + "/login/")
    expect(page.get_by_role("heading", name="Sign in")).to_be_visible()
    page.get_by_label("Email").fill(test_user["email"])
    page.get_by_label("Password").fill(test_user["password"])
    button(page, "Sign in").click()
    expect(page.get_by_role("heading", name=f"Welcome back, {test_user['name']}")).to_be_visible()
    page.get_by_role("link", name="Open Workspace").click()
    expect(page.get_by_text("CalculiX ready")).to_be_visible()

    # an invalid upload is rejected with a message
    bad = tmp_path / "bad.step"
    bad.write_text("not a step file")
    page.locator("input[type=file]").set_input_files(str(bad))
    expect(page.get_by_role("alert")).to_contain_text("Not a STEP file")
    button(page, "Dismiss").click()

    # a valid upload is accepted; with no support and load it cannot be run
    part = tmp_path / "plate.step"
    bd.export_step(bd.extrude(bd.Rectangle(80, 40), 5), str(part))
    page.locator("input[type=file]").set_input_files(str(part))
    expect(page.get_by_text("thickness 5.00 mm")).to_be_visible()
    expect(button(page, "Optimize and verify")).to_be_disabled()
    face = page.locator("select").nth(1)
    face.select_option("0")
    button(page, "Fix this face").click()
    face.select_option("2")
    button(page, "New load here").click()
    expect(button(page, "Optimize and verify")).to_be_enabled()

    # cancel a run
    button(page, "Wall bracket").click()
    expect(page.get_by_text("thickness 6.00 mm")).to_be_visible()
    shot(page, "1-setup")
    button(page, "Optimize and verify").click()
    button(page, "Cancel").click(timeout=LONG)
    expect(page.locator(".status")).to_contain_text("cancelled", timeout=60_000)

    # full run
    button(page, "Optimize and verify").click()
    expect(page.get_by_text("live, in progress")).to_be_visible(timeout=LONG)
    page.wait_for_timeout(8000)
    shot(page, "2-optimizing")
    expect(page.locator(".verdict")).to_contain_text("Independently verified", timeout=LONG)
    expect(page.locator(".headline")).to_have_text(re.compile(r"\d+\.\d% lighter"))
    shot(page, "3-compare")

    button(page, "Material and fields").click()
    for value, name in [("density", "4-density"), ("von_mises", "5-stress"), ("energy", None),
                        ("displacement", None), ("strain", None)]:
        page.locator(".toolbar select").nth(1).select_option(value)
        expect(page.locator(".legend")).to_be_visible()
        if name:
            shot(page, name)
    page.locator(".toolbar select").nth(0).select_option("baseline")
    button(page, "3D mesh: original").click()
    button(page, "3D mesh: optimized").click()
    shot(page, "6-verified-mesh")

    for label, head in [("Download STEP", b"ISO-10303-21"), ("Download STL", None), ("Download PDF report", b"%PDF")]:
        with page.expect_download() as info:
            page.get_by_role("link", name=label).click()
        data = Path(info.value.path()).read_bytes()
        assert len(data) > 500
        if head:
            assert data.startswith(head)

    # the downloaded STEP reopens as one valid solid
    with page.expect_download() as info:
        page.get_by_role("link", name="Download STEP").click()
    out = tmp_path / "optimized.step"
    info.value.save_as(str(out))
    solid = bd.import_step(str(out))
    assert len(solid.solids()) == 1 and solid.solids()[0].is_valid

    # results survive a reload
    page.reload()
    history = page.locator("aside.left select").last
    done = history.locator("option", has_text="done").first.get_attribute("value")
    history.select_option(done)
    expect(page.locator(".verdict")).to_be_visible(timeout=60_000)

    # narrow window: no horizontal scrolling
    page.set_viewport_size({"width": 800, "height": 900})
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    shot(page, "7-narrow")
    assert errors == []
