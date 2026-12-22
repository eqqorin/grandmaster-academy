"""Exercise Admin > Tools on localhost, with no external traffic or sends."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from member_fixture import member_open


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(browser, width, origin):
    ctx = browser.new_context(viewport={"width": width, "height": 844},
                              reduced_motion="reduce", service_workers="block")
    calls, errors = [], []
    headers = {"access-control-allow-origin": origin,
               "access-control-allow-methods": "GET,POST,OPTIONS",
               "access-control-allow-headers": "authorization,apikey,content-type",
               "cache-control": "no-store"}

    def intercept(route):
        req = route.request
        url = urlsplit(req.url)
        if req.url.startswith(origin + "/") and req.method == "GET":
            return route.continue_()
        if url.scheme != "https" or not (url.hostname or "").endswith(".supabase.co"):
            return route.abort()
        if req.method == "OPTIONS":
            return route.fulfill(status=204, headers=headers)
        endpoint = url.path.split("/")[-1]
        calls.append(endpoint)
        body = req.post_data_json or {}

        def reply(data):
            return route.fulfill(headers=headers, json=data)

        if endpoint == "academy_admin_summary":
            return reply({"online": 37 + calls.count(endpoint), "members": 34, "playing": 4, "waiting": 0,
                          "accounts": 152, "profiles": 149, "saved": 130, "newAccounts": 11, "synced": 53,
                          "regions": {"US": 96, "GB": 30, "CA": 20},
                          "results": {"today": 86, "total": 4321, "rated": 2480, "draws": 140,
                                      "mates": 1079, "timeouts": 132}})
        if endpoint == "academy_club117" and body.get("op") == "home":
            return reply({"admin": True, "host": True, "event": None, "pending": 0, "tickets": 0})
        if endpoint == "academy-discord":
            if body != {"action": "status"}:
                errors.append("Unexpected Discord operation")
                return route.abort()
            return reply({"channels": ["announcements", "daily-puzzles"]})
        if endpoint == "academy-public" and body.get("op") == "pick" and body.get("task") == "insights":
            return reply({"participants": 15, "ballots": 31, "repeat": 6, "returning": 8})
        if endpoint == "academy_beta100":
            return reply({"state": "open", "eligible": False, "status": None, "capacity": 10,
                          "accepted": 9, "remaining": 1, "pending": 0, "entries": []})
        if endpoint == "academy_game_log":
            return reply({"games": [], "more": False, "trends": {}})
        if endpoint == "academy_region":
            return reply({"code": "US"})
        if endpoint == "academy_card":
            return reply({"name": "Member", "mine": True, "bio": "", "revision": 1})
        return route.fulfill(status=403, headers=headers, json={"error": "No fixture"})

    ctx.route("**/*", intercept)
    ctx.route_web_socket("**/*", lambda socket: socket.close())
    page = ctx.new_page()
    page.set_default_timeout(15000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    panel = page.locator("#adminPanel")
    tools = panel.locator("#tools116")

    def check_tools():
        panel.locator("#toolsTab116").click()
        expect(tools).to_be_visible()
        for selector, label in [
            ("#broadcast118", "Send announcement"),
            ("#host117", "Schedule Founder's Challenge"),
            ("#moderation68", "Review creator lessons"),
            ("#pickMetrics > summary", "Daily Three participation"),
            ("#discord116 > summary", "Discord updates"),
        ]:
            control = tools.locator(selector)
            expect(control).to_be_visible(timeout=15000)
            expect(control).to_have_text(label)
        expect(panel.locator("#sprint116, #flags116")).to_have_count(0)
        assert "Sprint" not in panel.text_content()
        assert panel.evaluate("p => p.scrollWidth <= p.clientWidth + 2")
        assert "sprint_flags" not in calls

    try:
        member_open(page, origin + "/?account=1")
        panel.locator(":scope > summary").click()
        expect(panel.locator("#adminStats .adminMetric")).to_have_count(4)
        check_tools()
        for selector in ("#pickMetrics", "#discord116"):
            box = tools.locator(selector)
            if not box.evaluate("el => el.open"):
                box.locator("summary").click()
        expect(tools.locator("#metric67")).to_contain_text("15 voters")
        expect(tools.locator("#discord-channel option[value=announcements]")).to_have_count(1)
        panel.locator("#overviewTab116").click()
        previous = calls.count("academy_admin_summary")
        with page.expect_response(lambda r: r.url.endswith("/rpc/academy_admin_summary")
                                  and r.request.method == "POST"):
            panel.locator("#adminRefresh").click()
        assert calls.count("academy_admin_summary") > previous
        expect(panel.locator("#adminStats .adminMetric strong").first).to_have_text(
            str(37 + calls.count("academy_admin_summary")))
        check_tools()
        assert not errors, errors
        print(width, "All five admin tools visible before and after refresh. No sprint_flags calls.")
    finally:
        ctx.close()


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(root)))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            for engine, width in ((pw.chromium, 1280), (pw.webkit, 390)):
                browser = engine.launch()
                try:
                    check(browser, width, f"http://127.0.0.1:{server.server_port}")
                finally:
                    browser.close()
    finally:
        server.shutdown()
        server.server_close()
