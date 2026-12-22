"""Exercise all capture steps with a browser-generated test pattern. Never uses a real camera."""
from subprocess import Popen
from sys import executable
from urllib.request import urlopen
from time import sleep
from playwright.sync_api import sync_playwright, expect

URL = "http://127.0.0.1:8765/"
proc = Popen([executable, "-B", "-m", "academy_age.server"])
try:
    for _ in range(80):
        if proc.poll() is not None:
            raise SystemExit("Lab failed to start")
        try:
            with urlopen(URL, timeout=1) as resp:
                if resp.status == 200:
                    break
        except OSError:
            sleep(.2)
    else:
        raise RuntimeError("Test server unavailable")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
        for choice, width, steps in [("passport",390,4), ("card",1280,5)]:
            page = browser.new_page(viewport={"width":width,"height":844})
            page.set_default_timeout(12000)
            errors, external, posts = [], [], []
            page.on("pageerror", lambda e: errors.append(str(e)))
            def route(r):
                if not r.request.url.startswith(URL):
                    external.append("external")
                    r.abort()
                else:
                    if r.request.method == "POST":
                        posts.append(r.request.url[len(URL):])
                    r.continue_()
            page.route("**/*", route)
            page.goto(URL)
            expect(page.locator("#start")).to_be_disabled()
            page.select_option("#documentType", choice)
            page.check("#consent")
            page.click("#start")
            expect(page.locator("#shutter")).to_be_enabled()
            page.click("#reset")
            assert page.evaluate("document.querySelector('#preview').srcObject === null")
            expect(page.locator("#consent")).not_to_be_checked()
            page.check("#consent")
            page.click("#start")
            poses = []
            for i in range(steps):
                expect(page.locator("#shutter")).to_be_enabled()
                poses.append(page.locator("#viewfinder").get_attribute("data-pose"))
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
                page.click("#shutter")
            expect(page.locator("#result")).to_have_attribute("data-result", "inconclusive")
            assert poses[-3] == "center" and set(poses[-2:]) == {"left", "right"}
            assert poses[:-3] == (["passport"] if choice=="passport" else ["cardFront","cardBack"])
            assert page.evaluate("document.querySelector('#preview').srcObject === null")
            assert not errors and not external, (errors, external)
            assert posts == ["api/start", "api/start", "api/check"], posts
            print("Synthetic camera, cancellation, cleanup and closed result passed", choice, width)
            page.close()
        browser.close()
finally:
    proc.terminate()
    proc.wait(timeout=10)
