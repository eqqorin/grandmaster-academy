"""Exercise the browser client with a fake identity and HTTP responses only."""

import http.server, json, threading
from playwright.sync_api import sync_playwright


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
    a = b.new_page(service_workers="block")
    a.set_default_timeout(5000)
    errors = []
    a.on("pageerror", lambda e: errors.append(str(e)))
    a.on(
        "dialog",
        lambda d: d.accept("tester@example.com") if d.type == "prompt" else d.accept(),
    )
    remote = []

    def api(route):
        req = route.request
        path = req.url.split("?")[0].split("/")[-1]
        data = {}
        status = 200
        if req.method == "OPTIONS":
            pass
        elif path == "verify":
            data = {"access_token": "mock", "user": {"email": "tester@example.com"}}
        elif path == "otp":
            pass
        else:
            assert req.headers.get("authorization") == "Bearer mock"
            if path == "academy_progress":
                data = remote
            elif path == "save_academy":
                body = req.post_data_json
                if body["expected"] != (remote[0]["revision"] if remote else 0):
                    status = 409
                else:
                    data = body["expected"] + 1
                    remote[:] = [
                        {
                            "payload": body["snapshot"],
                            "revision": data,
                            "modified": "2026-01-01",
                        }
                    ]
            elif path == "delete_academy_account":
                remote.clear()
            else:
                assert path == "logout"
        route.fulfill(
            status=status,
            json=data,
            headers={
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Headers": "* ,authorization",
                "Access-Control-Allow-Methods": "POST,GET,OPTIONS",
            },
        )

    a.route(
        "**/config.js",
        lambda r: r.fulfill(
            content_type="text/javascript",
            body="export const project='https://mock.supabase.co', publishable='sb_publishable_test'",
        ),
    )
    a.route("https://mock.supabase.co/**", api)
    a.goto(f"http://127.0.0.1:{server.server_port}/")
    a.evaluate(
        """()=>{localStorage.clear();localStorage['gm-academy-v1']=JSON.stringify({0:{level:2,attempts:3,due:0}});localStorage['gm-tactics-v3']=JSON.stringify({1:{clean:true}});localStorage['gm-appearance']=JSON.stringify({theme:'ocean',piece:'vector2'})}"""
    )
    a.reload()
    a.evaluate("page('progress')")
    assert "55 XP" in a.inner_text("#metrics")
    a.reload()
    assert a.input_value("#themeChoice") == "ocean"
    a.evaluate("page('coach')")
    assert "55" in a.inner_text("#coachStats")
    a.evaluate("page('course')")
    a.fill(
        "#backup",
        '{"gm-academy-v1":{},"gm-tactics-v3":{},"gm-daily-plan":{},"gm-appearance":{"__proto__":{}}}',
    )
    a.click("#backupin")
    assert "Invalid" in a.inner_text("#backupstatus")
    a.evaluate("page('account')")

    def login():
        a.fill("#email", "tester@example.com")
        a.click("#sendCode")
        a.wait_for_selector('#cloudInfo:has-text("inbox")')
        a.fill("#code", "123456")
        a.click("#signIn")
        a.wait_for_selector("#revision:not(:empty)")

    login()
    a.click("#pushData")
    a.wait_for_selector('#revision:has-text("revision 1")')
    assert remote[0]["payload"]["gm-appearance"]["theme"] == "ocean"
    remote[0]["revision"] = 2
    a.click("#pushData")
    a.wait_for_selector('#cloudInfo:has-text("refreshed")')
    assert remote[0]["revision"] == 2
    a.evaluate("localStorage.removeItem('gm-tactics-v3')")
    with a.expect_navigation():
        a.click("#pullData")
    assert a.evaluate("JSON.parse(localStorage['gm-tactics-v3'])[1].clean")
    a.evaluate("page('account')")
    login()
    a.click("#erase")
    a.wait_for_selector('#cloudInfo:has-text("deleted")')
    assert not remote and not errors, errors
    print(
        "Beta persistence, duplicate migration, malformed backup and simulated sync lifecycle passed"
    )
server.shutdown()
