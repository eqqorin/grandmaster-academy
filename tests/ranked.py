"""Local test accounts with fake Auth responses and real PostgreSQL rules."""

import os, json, threading, http.server, subprocess
from playwright.sync_api import sync_playwright, expect


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Quiet)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"
proc = subprocess.Popen(
    ["node", "tests/local-players.mjs"],
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    text=True,
)
assert proc.stdout.readline().strip() == "ready"


def route(r):
    req = r.request
    if req.method == "OPTIONS":
        data = {}
    elif "/auth/v1/settings" in req.url:
        data = {"external": {}}
    elif "/auth/v1/signup" in req.url:
        assert len(req.post_data_json["password"]) >= 12
        data = {"email": req.post_data_json["email"]}
    elif "/auth/v1/token" in req.url:
        email = req.post_data_json["email"]
        n = email[0]
        data = {"access_token": "test" + n, "user": {"email": email}}
    elif "/auth/v1/user" in req.url:
        assert req.method == "PUT" and req.headers["authorization"].startswith("Bearer test")
        assert len(req.post_data_json["password"]) >= 12
        data = {}
    elif "/rest/v1/academy_progress" in req.url:
        data = []
    elif "/functions/v1/" in req.url:
        print(
            json.dumps(
                dict(
                    authorization=req.headers.get("authorization"),
                    input=req.post_data_json,
                )
            ),
            file=proc.stdin,
            flush=True,
        )
        data = json.loads(proc.stdout.readline())
    else:
        raise AssertionError(req.url)
    r.fulfill(
        status=400 if "error" in data else 200,
        json=data,
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "apikey,authorization,content-type",
            "Access-Control-Allow-Methods": "POST,GET,PUT,OPTIONS",
        },
    )


expect.set_options(timeout=15000)
with sync_playwright() as p:
    mobile = bool(os.getenv("WEBKIT"))
    b = p.webkit.launch() if mobile else p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])

    def player(n):
        a = b.new_page(service_workers="block", **(p.devices["iPhone 13"] if mobile else dict(viewport=dict(width=390, height=850))))
        a.route("https://*.supabase.co/**", route)
        a.route_web_socket("wss://**", lambda ws: ws.close())
        a.set_default_timeout(12000)
        a.goto(url)
        a.select_option("#navChoice", "account")
        a.fill("#email", str(n) + "@example.invalid")
        a.fill("#playerPassword", "local-fixture-only")
        eye=a.locator('[aria-controls="playerPassword"]')
        eye.click()
        expect(a.locator("#playerPassword")).to_have_attribute("type","text")
        eye.click()
        expect(a.locator("#playerPassword")).to_have_attribute("type","password")
        eye.click()
        a.click("#registerPlayer")
        expect(a.locator("#playerPassword")).to_have_attribute("type","password")
        expect(a.locator("#cloudInfo")).to_contain_text("confirm registration")
        a.fill("#playerPassword", "local-fixture-only")
        a.click("#passwordLogin")
        a.wait_for_selector("#sync")
        a.click("#sync summary")
        a.fill("#newPassword", "test-recovery-only")
        a.click('[aria-controls="newPassword"]')
        expect(a.locator("#newPassword")).to_have_attribute("type","text")
        a.click("#changePassword")
        expect(a.locator("#cloudInfo")).to_contain_text("Password updated")
        assert not a.input_value("#newPassword")
        a.click('#sync [data-go="online"]')
        a.wait_for_selector("#setHandle")
        a.fill("#handle", "User" + str(n))
        a.click("#saveHandle")
        expect(a.locator("#identity")).to_contain_text("1200 Elo")
        assert a.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if mobile:
            a.tap("#rated")
        else:
            a.click("#rated")
        return a

    a = player(1)
    a.click("#practiceToggle")
    for sq in ("e2","e4"):
        a.click('#liveBoard [data-square="'+sq+'"]')
    expect(a.locator("#warmStatus")).to_contain_text("Your move")
    expect(a.locator("#liveBoard .last")).to_have_count(2)
    expect(a.locator("#liveMoves")).to_be_empty()
    b2 = player(2)
    for x in (a, b2):
        x.wait_for_selector('button:text-is("Resign")')
        assert x.evaluate("document.documentElement.scrollWidth <= innerWidth")
        expect(x.locator("#practiceToggle")).to_be_hidden()
        expect(x.locator("#liveMoves")).to_be_empty()
        expect(x.locator("#liveBoard .last")).to_have_count(0)
    if mobile:
        white = a if "White" in a.inner_text("#myName") else b2
        for square in ["e2","e4"]:
            white.tap('#liveBoard [data-square="'+square+'"]')
        for x in (a,b2):
            expect(x.locator("#liveMoves")).to_contain_text("e4")
    a.select_option("#navChoice", "arena")
    assert a.is_visible("#online")
    a.on("dialog", lambda d: d.accept())
    a.click('button:text-is("Resign")')
    for x, rank in [(a, "1184"), (b2, "1216")]:
        expect(x.locator("#gameStatus")).to_contain_text("Resignation")
        x.click('button:text-is("Back to lobby")')
        expect(x.locator("#identity")).to_contain_text(rank + " Elo")
        expect(x.locator("#leaders li").first).to_contain_text("User2")
        with x.expect_response(lambda r: "/functions/v1/" in r.url):
            x.select_option("#period", "week")
        x.wait_for_selector('#netState:has-text("Ready")')
        expect(x.locator("#leaders li").first).to_contain_text("1 pts")
    print(
        "Two test identities, player names, matchmaking, training lock, resignation, ratings and leaderboard passed"
    )
proc.stdin.close()
proc.wait()
server.shutdown()
