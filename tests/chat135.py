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
    lobby = {"room": "global", "admin": True, "items": [], "slot": 1, "pin": None}
    thread = {"handle": "TestRook", "items": [], "status": "online", "unread": 0}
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
            if op == "lobby":
                return reply(lobby)
            if op == "thread":
                return reply(thread)
            if op in ("typing", "unread", "muted", "inbox"):
                return reply({"unread": 0, "items": []})
            if op in ("post", "pin", "dm"):
                text = payload["body"]
                writes[op, text] += 1
                if text != "Nice move":
                    reason = "Please try again later" if text == "slow" else "Chat message blocked"
                    code = "P0002" if text == "unknown" else "P0001"
                    return reply({"message": reason, "code": code}, 400)
                item = {"id": payload.get("nonce"), "handle": "Member", "body": text,
                        "mine": True, "kind": "text", "sent": DATE, "reactions": []}
                if op == "dm":
                    thread["items"].append(item)
                    return reply(thread)
                if op == "post":
                    lobby["items"].append(item)
                else:
                    lobby["pin"] = item
                return reply(lobby)
        if endpoint == "academy-public":
            if op == "contact" and body.get("task") == "chat_read":
                return reply(match)
            if op == "contact" and body.get("task") == "chat_send":
                text = body["body"]
                writes["match", text] += 1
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
            if text == "held" and surface == "pin":
                continue  # The announcement editor is read-only until acknowledged.
            draft.fill(text)
            submit.click()
            if text == "held":
                page.wait_for_function("!!window.release135")
                draft.fill("Next draft")
                if surface == "dm":
                    submit.click()  # A queued follow-up must stay in the composer.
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
        if width < 1050:
            el("#showLobby96").click()
        expect(el("#managePin112")).to_be_visible(timeout=15000)
        exercise("post", "#say96", "#send112", "#notice96", "#feed96 .pending123",
                 "#feed96 article:not(.pending123)")
        # Unknown server failures keep the original unconfirmed-delivery path.
        el("#say96").fill("unknown")
        el("#send112").click()
        pending = el("#feed96 .pending123")
        expect(pending).to_contain_text("Delivery unconfirmed")
        expect(pending.get_by_role("button", name="Retry")).to_be_visible()
        pending.get_by_role("button", name="Dismiss").click()
        el("#managePin112").click()
        exercise("pin", "#chatActions112 textarea", "#chatActions112 button.action112:first-of-type",
                 "#pinNotice135", None, "#pin112 p")
        if width < 1050:
            el("#hideLobby96").click()
        page.evaluate("""async () => {
          const {messages112} = await import('./messages112.js?v=125');
          messages112('TestRook');
        }""")
        exercise("dm", "#dmBody112", "#dmSend112", "#messages112 .mailStatus112 [role=status]",
                 "#mailFeed112 .mine112, #messages112 .mailStatus112 button:visible", "#mailFeed112")
        el("#mailClose112").click()
        active = True
        page.evaluate("window.page('online')")
        el("#chatSummary").click()
        exercise("match", "#chatText", "#chatCompose button", "#chatError", "#chatLog .ownLine", "#chatLog")
        # Check the complete write history, including delayed or queued retries.
        expected = Counter((surface, text) for surface in ("post", "pin", "dm", "match")
                           for text in ("blocked", "slow", "held", "Nice move")
                           if (surface, text) != ("pin", "held"))
        expected["post", "unknown"] = 1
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
