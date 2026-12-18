import os, json, threading, http.server


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = (
        p.webkit.launch()
        if os.getenv("WEBKIT")
        else p.chromium.launch(
            executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
            args=["--no-sandbox"],
        )
    )
    a = b.new_page()
    a.route(
        "https://*.supabase.co/**",
        lambda route: route.fulfill(
            status=200,
            headers={
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Headers": "*",
            },
            json={
                "stats": {"wins": 0, "draws": 0, "games": 0},
                "leaders": [],
                "history": [],
            },
        ),
    )
    errors = []
    a.on("pageerror", lambda e: errors.append(str(e)))
    a.on("dialog", lambda d: d.accept())
    a.set_default_timeout(7000)
    a.goto(f"http://127.0.0.1:{server.server_port}/")
    a.evaluate("navigator.serviceWorker.ready.then(()=>true)")

    def nav(k):
        a.evaluate("k=>page(k)", k)

    def click(s):
        a.locator(s).first.click()

    def play(m):
        for s in [m[:2], m[2:4]]:
            click('#studyBoard [aria-label^="' + s + '"]')
        if len(m) > 4:
            click('#promote button:has-text("=' + m[4].upper() + '")')

    for w in [320, 390, 768, 1280]:
        a.set_viewport_size(dict(width=w, height=850))
        for k in a.locator("nav button").evaluate_all("bs=>bs.map(b=>b.dataset.page)"):
            if a.is_visible("#navChoice"):
                a.select_option("#navChoice", k)
            else:
                click('[data-page="' + k + '"]')
            assert a.is_visible("#" + k), (w, k)
            assert a.evaluate("document.documentElement.scrollWidth") <= w, (
                w,
                k,
                a.evaluate("document.documentElement.scrollWidth"),
            )
    print("navigation and widths passed", errors, flush=True)
    nav("home")
    click('[data-go="paths"]')
    click("#syllabus button")
    play("e2e4")
    play("e4d5")
    assert "Clean" in a.inner_text("#outcome")
    click("#again")
    play("e2e4")
    play("e4d5")
    assert (
        a.evaluate('Object.keys(JSON.parse(localStorage["gm-study"]).wins).length') == 1
    )
    for line in [
        "e2e4 g1f3 f1c4 e1g1",
        "g8f6",
        "g5g7",
        "a1a8",
        "a7a8q",
        "e1e2",
        "e5d6",
        "e4e5 e5f6",
        "f3e5 c4f7 c3d5",
        "c5d4 g8f6 a7a6",
        "b6b7 b7b8q",
        "e5d5 d5c6 c6b6 b6a7",
        "a1g1 a6a7 a7a8q",
        "c7c8r c8a8",
        "d5g8 h6f7",
        "a6b6 b6b1 b1f1",
        "b5b6 c5c6 a5a6",
    ]:
        click("#continue")
        for m in line.split():
            play(m)
        assert "Clean" in a.inner_text("#outcome"), line
    nav("paths")
    assert a.locator("#syllabus > button:enabled").count() == 3
    click("#syllabus > button")
    assert "Practical exam" in a.inner_text("#topic")
    nav("progress")
    assert "180 XP" in a.inner_text("#metrics")
    nav("lab")
    a.select_option("#motif", "mateIn2")
    pid = a.inner_text("#level").split()[1]
    moves = next(r[2] for r in json.load(open("assets/problems.json")) if r[0] == pid)
    for m in moves[::2]:
        play(m)
    assert "Checkmate" in a.inner_text("#outcome")
    print("course exams, puzzle and rewards passed", flush=True)
    nav("catalog")
    click("#catload")
    a.wait_for_selector("#catresults button")
    assert "500 ECO" in a.inner_text("#catstatus")
    nav("settings")
    a.select_option("#themeChoice", "aurora")
    a.select_option("#pieceChoice", "etched")
    nav("book")
    a.fill("#lineName", "<img src=x onerror=alert(1)>")
    a.fill("#notation", "1. e4 e5 2. Nf3")
    click("#saveLine")
    assert not a.locator("#entries img").count()
    click("#entries button")
    for s in ["e2", "e4", "g1", "f3"]:
        click('#ctboard button:has(.coord:text-is("' + s + '"))')
        if s == "e4":
            a.wait_for_timeout(450)
    assert "Clean exam" in a.inner_text("#ctfeedback")
    nav("course")
    click("#backupout")
    backup = a.input_value("#backup")
    a.fill("#backup", '{"gm-academy-v1":[]}')
    click("#backupin")
    assert "Invalid" in a.inner_text("#backupstatus")
    a.fill("#backup", backup)
    with a.expect_navigation():
        click("#backupin")
    assert a.evaluate('JSON.parse(localStorage["gm-lines"]).length') == 1
    assert (
        a.input_value("#themeChoice") == "aurora"
        and a.input_value("#pieceChoice") == "etched"
    )
    print("catalog, repertoire, backup passed", flush=True)
    nav("library")
    click("#cards button")
    click("#next")
    assert a.locator("#board .last").count() == 2
    a.select_option("#color", "b")
    click("#drill")
    a.wait_for_timeout(550)
    assert a.locator("#board button").first.get_attribute("data-square") == "h1"
    nav("arena")
    a.fill("#pgnbox", '[SetUp "1"]\n[FEN "7k/P7/1K6/8/8/8/8/8 w - - 0 1"]\n\n*')
    click("#pgnin")
    click('#aboard [aria-label="a7"]')
    click('#aboard [aria-label="a8"]')
    click('#apromo button:has-text("Queen")')
    assert "a8=Q" in a.inner_text("#ahistory")
    a.fill("#pgnbox", "1. e4 e5 2. Nf3")
    click("#pgnin")
    click("#reviewCurrent")
    a.select_option("#depth", "8")
    click("#reviewStart")
    a.wait_for_selector('#reviewStatus:has-text("complete")', timeout=35000)
    assert a.locator("#reviewRows details").count() == 3
    assert (
        "Engine line (estimate): " in a.locator("#reviewRows").text_content()
        and a.locator("#reviewRows")
        .text_content()
        .split("Engine line (estimate): ")[1]
        .strip()
    )
    click("#reviewStart")
    click("#reviewStop")
    assert "stopped" in a.inner_text("#reviewStatus")
    server.shutdown()
    server.server_close()
    a.reload()
    nav("catalog")
    click("#catload")
    a.wait_for_selector("#catresults button")
    nav("arena")
    click("#analyze")
    a.wait_for_selector('#engineinfo:has-text("Best move")', timeout=15000)
    assert not errors, errors
    print("review, cancellation, offline catalog and offline engine passed")
