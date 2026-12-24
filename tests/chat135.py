"""Real chat forms in a disposable member session. All writes are intercepted."""
from collections import Counter
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from member_fixture import member_open

BLOCKED = "Message blocked for safety. Please rephrase it."
SLOW = "Please wait a moment before sending again."
MATCH = "00000000-0000-4000-8000-000000000001"
DATE = "2026-12-22T00:01:00Z"


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(browser, width, origin):
    ctx = browser.new_context(viewport={"width": width, "height": 844},
                              reduced_motion="reduce", service_workers="block")
    headers = {"access-control-allow-origin": origin,
               "access-control-allow-methods": "GET,POST,OPTIONS",
               "access-control-allow-headers": "authorization,apikey,content-type",
               "cache-control": "no-store"}
    writes, errors = Counter(), []
    match = {"state": "open", "items": []}
    active = False

    def intercept(route):
        req = route.request
        if req.url.startswith(origin + "/") and req.method == "GET":
            return route.continue_()
        url = urlsplit(req.url)
        if url.scheme != "https" or not (url.hostname or "").endswith(".supabase.co"):
            return route.abort()
        if req.method == "OPTIONS":
            return route.fulfill(status=204, headers=headers)
        endpoint = url.path.split("/")[-1]
        body = req.post_data_json or {}
        op = body.get("op")

        def reply(data, status=200):
            return route.fulfill(headers=headers, status=status, json=data)

        if endpoint == "academy_chat113":
            payload = body.get("payload") or {}
            if op == "mute":
                assert payload["handle"] == "TestRook"
                writes["mute", str(payload["muted"])] += 1
                return reply({"muted": payload["muted"]})
            if op in ("post", "pin", "dm", "lobby", "thread"):
                writes["retired", op] += 1
        if endpoint == "academy-public":
            if op == "contact" and body.get("task") == "chat_read":
                return reply(match)
            if op == "contact" and body.get("task") == "chat_send":
                assert body["topic"] == "age13_265"
                text = body["body"]
                writes["match", text] += 1
                if text == "unknown":
                    return reply({"error": "Temporary failure"}, 503)
                if text != "Nice move":
                    return reply({"error": "Please try again later" if text == "slow" else "Invalid message"}, 400)
                match["items"].append({"nonce": body["nonce"], "mine": True, "sent": DATE, "body": text})
                return reply(match)
            if op == "lobby":
                return reply({"name": "Member", "rating": 800, "active": MATCH if active else None,
                              "stats": {"wins": 0, "draws": 0, "games": 0}, "history": [], "leaders": []})
            if op == "read" and active:
                return reply({"id": MATCH, "version": 1, "kind": "friend", "waiting": False,
                              "white": "Member", "black": "TestRook", "side": "w", "moves": [],
                              "seconds": 600, "inc": 0, "rated": False, "stamp": DATE,
                              "white_ms": 600000, "black_ms": 600000, "result": None})
            if op == "social" and body.get("task") == "block":
                assert body["name"] == "TestRook"
                writes["match", "block"] += 1
                return reply({"ok": True})
            if op == "social":
                return reply({"me": "Member", "items": [], "people": [], "friends": [], "alerts": [],
                              "requests": [], "named": True, "scope": "hidden", "queues": []})
        if endpoint == "academy_club117" and op == "home":
            return reply({"event": None, "apply": False})
        if endpoint == "academy_card":
            return reply({"name": "Member", "mine": True, "bio": "", "revision": 1})
        if endpoint == "academy_game_log":
            return reply({"games": [], "more": False, "trends": {}})
        if endpoint == "academy_flags":
            return reply({})
        return reply({"error": "No fixture"}, 403)

    ctx.route("**/*", intercept)
    ctx.route_web_socket("**/*", lambda socket: socket.close())
    page = ctx.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(15000)
    # Hold one response until we have typed the next draft. Never rely on a
    # network race, a sleep, or a timer to reproduce this interleaving.
    page.add_init_script("""(() => {
      const original = window.fetch;
      window.fetch = async (url, init) => {
        const result = await original(url, init);
        if (init?.body?.includes?.('"body":"held"'))
          await new Promise(resolve => { window.release135 = () => { delete window.release135; resolve(); }; });
        return result;
      };
    })()""")
    el = page.locator

    def exercise(surface, field, button, status, pending, sent):
        draft, submit, feedback = el(field), el(button), el(status)
        expect(draft).to_be_editable(timeout=15000)
        for text, reason in (("blocked", BLOCKED), ("slow", SLOW), ("held", BLOCKED)):
            draft.fill(text)
            submit.click()
            if text == "held":
                page.wait_for_function("!!window.release135")
                draft.fill("Next draft")
                page.evaluate("window.release135()")
            expect(feedback).to_be_visible()
            expect(feedback).to_have_text(reason)
            expect(draft).to_be_editable()
            expect(draft).to_have_value("Next draft" if text == "held" else text)
            if pending:
                expect(el(pending)).to_have_count(0)
            assert writes[surface, text] == 1
        draft.fill("Nice move")
        submit.click()
        expect(el(sent)).to_contain_text("Nice move")
        assert writes[surface, "Nice move"] == 1
        print(width, surface, "rejection and rewrite passed", flush=True)

    try:
        member_open(page, origin + "/?go=home")
        expect(el("#lounge96:visible, #messages112:visible, #voice96:visible")).to_have_count(0)
        active = True
        page.evaluate("window.page('online')")
        el("#chatSummary").click()
        exercise("match", "#chatText", "#chatCompose button", "#chatError", "#chatLog .ownLine", "#chatLog")
        expect(el("#chatInfo")).to_contain_text("13 or older")
        el("#chatText").fill("unknown")
        el("#chatCompose button").click()
        pending = el("#chatLog .ownLine").filter(has_text="Delivery unconfirmed")
        expect(pending.get_by_role("button", name="Retry")).to_be_visible()
        pending.get_by_role("button", name="Dismiss").click()
        controls = el("#chatActions")
        controls.get_by_role("button", name="Mute", exact=True).click()
        expect(el("#chatText")).to_be_hidden()
        expect(el("#chatLog")).to_be_empty()
        controls.get_by_role("button", name="Unmute").click()
        expect(el("#chatText")).to_be_editable()
        page.on("dialog", lambda dialog: dialog.accept())
        controls.get_by_role("button", name="Block player").click()
        expect(el("#chatInfo")).to_contain_text("Player blocked")
        expect(el("#chatText")).to_be_hidden()
        expect(el("#chatLog")).to_be_empty()
        expected = Counter(("match", text) for text in ("blocked", "slow", "held", "Nice move", "unknown", "block"))
        expected["mute", "True"] = expected["mute", "False"] = 1
        assert writes == expected, writes
        assert not errors, errors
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
