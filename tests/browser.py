"""Run only on a fresh, disposable database. See README."""

import os
import socket
import subprocess
import sys
import time
from tempfile import TemporaryDirectory
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright


def run(page, url):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url, wait_until="networkidle")
    profit = page.locator(".metrics strong").first
    expect(profit).to_have_text("1 610 ₽")
    page.locator(".recharts-bar-rectangle").first.hover()
    page.click(".summary .tabs button:last-child")
    expect(page.locator(".summary")).to_contain_text("1 410 ₽")
    page.locator(".summary .item").first.click()
    expect(page.locator("dialog")).to_contain_text("Партия №1")
    page.keyboard.press("Escape")
    page.click(".period")
    page.locator("dialog input").first.fill("2026-12-06")
    page.locator("dialog input").last.fill("2026-12-06")
    page.click("dialog .primary")
    expect(profit).to_have_text("200 ₽")
    expect(page.locator(".metrics strong").last).to_have_text("4 000 ₽")
    page.click(".period")
    page.get_by_text("Весь период").click()
    expect(profit).to_have_text("1 610 ₽")
    page.click(".head .primary")
    page.click("dialog .tabs button:last-child")
    page.fill("[name=day]", "2026-12-02")
    page.fill("[name=price]", "900")
    page.click("dialog .primary")
    expect(profit).to_have_text("1 710 ₽")
    page.click(".head .primary")
    page.fill("[name=qty]", "3")
    page.fill("[name=price]", "1500.50")
    page.fill("[name=commission]", "100.25")
    page.click("dialog .primary")
    expect(page.locator("dialog [role=alert]")).to_contain_text("не хватает")
    page.fill("[name=qty]", "1")
    page.click("dialog .primary")
    expect(profit).to_have_text("2 110,25 ₽")
    page.reload()
    expect(profit).to_have_text("2 110,25 ₽")
    page.click("nav button:last-child")
    expect(page.locator(".balances")).to_contain_text("1 шт.")
    page.click(".demo")
    page.click("dialog .primary")
    expect(profit).to_have_text("1 610 ₽")
    for width in [320, 390, 768, 1024, 1440]:
        page.set_viewport_size({"width": width, "height": 900})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (
            width
        )
    assert not errors, errors


if __name__ == "__main__":
    with TemporaryDirectory() as temp, socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        sock.close()
        url = f"http://127.0.0.1:{port}"
        server = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "backend.main:app",
                "--port",
                str(port),
                "--log-level",
                "warning",
            ],
            env={**os.environ, "EXPIM_DB": os.path.join(temp, "ledger.db")},
        )
        try:
            for _ in range(100):
                if server.poll() is not None:
                    raise RuntimeError("Test server failed")
                try:
                    with urlopen(url + "/api/report", timeout=1):
                        break
                except OSError:
                    time.sleep(0.1)
            else:
                raise TimeoutError("Test server unavailable")
            with (
                sync_playwright() as playwright,
                playwright.chromium.launch() as browser,
            ):
                run(browser.new_page(), url)
                print("OK")
        finally:
            server.terminate()
            server.wait(timeout=10)
