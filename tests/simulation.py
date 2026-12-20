import http.server, threading, os
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Quiet)
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = (
        p.webkit.launch()
        if os.getenv("WEBKIT")
        else p.chromium.launch(
             args=["--no-sandbox"]
        )
    )
    a = b.new_page(viewport=dict(width=390, height=850))
    a.route("https://*.supabase.co/**",lambda r:r.abort())
    a.set_default_timeout(12000)
    errors = []
    a.on("pageerror", lambda e: errors.append(str(e)))
    member_open(a,f"http://127.0.0.1:{server.server_port}/")
    a.click("[data-destination=more]")
    a.click('#nav details:has([data-page="arena"]) summary')
    a.click('#nav [data-page="arena"]')
    a.click("#startSim")

    def move(u):
        for s in [u[:2], u[2:]]:
            a.click('#aboard [data-square="' + s + '"]')

    def wait():
        a.wait_for_selector("#responses strong")
        print(a.inner_text("#responses"), flush=True)

    move("e2e4")
    wait()
    assert a.is_visible("#resample")
    for elo in range(400, 2601, 200):
        a.select_option("#elo", str(elo))
        assert str(elo) in a.inner_text(
            "#responses"
        ) and "Stockfish best" in a.inner_text("#responses")
        assert a.evaluate("document.documentElement.scrollWidth") <= 390
    a.click("#resample")
    a.locator("#responses button").first.click()
    assert "Suggested counter" in a.inner_text("#simStatus")
    a.click("#aundo")
    assert not a.inner_text("#ahistory")
    move("d2d4")
    a.click("#aundo")
    a.wait_for_timeout(2600)
    assert not a.inner_text("#responses")
    a.select_option("#aside", "b")
    wait()
    a.locator("#responses button").last.click()
    assert "Suggested counter" in a.inner_text("#simStatus")
    a.select_option("#aside", "w")
    a.click("#arenaImport summary")
    a.fill("#pgnbox", "1. f3 e5 2. g4")
    a.click("#pgnin")
    a.select_option("#amode", "sim")
    wait()
    assert "Qh4#" in a.inner_text("#responses")
    a.locator("#responses button").last.click()
    assert "checkmate" in a.inner_text("#astatus")
    a.click("#mateResult button:text-is('Play again')")
    assert not a.inner_text("#responses")
    assert not errors, errors
    print("Simulator passed")
server.shutdown()
