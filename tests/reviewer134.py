"""Private reviewer page against the exact SQL samples, with a local-only pass."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
import json, secrets, re

root = Path(__file__).resolve().parents[1]
migration = (root / "supabase/migrations/20261222013400_reviewer.sql").read_text()
games = [{"pgn":pgn} for pgn in re.findall(r"\$pgn\$(.*?)\$pgn\$",migration,re.S)]
assert len(games)==3
profile = dict(name="ChessDir Reviewer", server_time="2026-12-22T15:00:00Z",
               expires_at="2027-01-05T15:00:00Z", games=games)
passcode = secrets.token_hex(32)
endpoint = "https://oernkxmknkwxsiibtqbn.supabase.co/rest/v1/rpc/academy_reviewer134"

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

def run(browser,width):
    ctx=browser.new_context(viewport={"width":width,"height":875},service_workers="block")
    errors, denied, loaded, checks = [],[],[],[]
    def intercept(route):
        r=route.request
        url=urlsplit(r.url)
        if r.url==endpoint:
            cors={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"apikey,content-type",
                  "Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store"}
            if r.method=="OPTIONS":
                return route.fulfill(status=204,headers=cors)
            assert r.method=="POST" and "authorization" not in r.headers and not r.headers.get("referer")
            assert set(r.post_data_json)=={"pass"}
            raw=r.post_data_json["pass"]
            checks.append(raw==passcode)
            data=None
            if raw==passcode:
                data=profile
            elif raw=="1"*64:
                data=dict(profile,expires_at="2026-12-22T15:00:02Z")
            elif raw=="2"*64:
                data=dict(profile,expires_at=profile["server_time"])
            return route.fulfill(status=200,body=json.dumps(data),content_type="application/json",headers=cors)
        if (r.method!="GET" or url.netloc!=host or passcode in r.url or
            passcode in str(r.headers) or url.path in ("/account.js","/gallery.js","/members81.js","/sw.js")):
            denied.append(url.path)
            return route.abort()
        if "/sf19/" in url.path: loaded.append(url.path)
        return route.continue_()
    ctx.route("**/*",intercept)
    ctx.route_web_socket("**/*",lambda ws:ws.close())
    page=ctx.new_page()
    page.set_default_timeout(9000)
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda msg:print("browser:",msg.text[:180],flush=True) if msg.type=="error" else None)
    def fit():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+2"),page.evaluate(
          "Array.from(document.querySelectorAll('body *')).filter(x=>x.getBoundingClientRect().right>innerWidth+2).map(x=>x.id||x.className).slice(0,12)")
    def check_storage():
        assert page.evaluate("Object.entries(localStorage)") == [["member-fixture","keep"]]
        assert page.evaluate("Object.entries(sessionStorage)") == [["member-fixture","keep"]]
        assert passcode not in page.content() and passcode not in page.url
    def review_done(engine="Lite"):
        status=page.locator("#reviewStatus")
        try:
            expect(status).to_contain_text("Review complete",timeout=50000)
        finally:
            print(width, page.locator("body").inner_text()[:360] if not status.count() else status.inner_text(), errors, flush=True)
        expect(status).to_contain_text(engine)
        assert page.locator("#reviewBoard .sq").count()==64
        assert page.locator("#reviewBoard .sq svg").count()>=20
        assert page.locator("#both84 .side94").count()==2
        size=page.locator("#reviewBoard").bounding_box()
        assert size and size["width"]>240 and abs(size["width"]-size["height"])<3,size
        square=page.locator("#reviewBoard .sq").first.bounding_box()
        assert abs(8*square["width"]-size["width"])<10,square
        fit()
    path=base+"/reviewer/"
    try:
        page.goto(path)
        expect(page.locator("#gateMsg134")).to_contain_text("complete private link")
        page.evaluate("for(const s of [localStorage,sessionStorage]) s.setItem('member-fixture','keep')")
        page.goto(path+"#bad-link")
        expect(page.locator("#gateMsg134")).to_contain_text("complete private link")
        assert not checks
        for token in ["0"*64,"2"*64]:
            page.goto(path+"#"+token)
            expect(page.locator("#gateTitle134")).to_have_text("Invitation unavailable")
            assert not page.is_visible("#profile134")
        page.goto(path+"#"+"1"*64)
        page.locator("#profile134").wait_for()
        expect(page.locator("#gateTitle134")).to_be_visible(timeout=5000)
        expect(page.locator("#gateTitle134")).to_have_text("Invitation unavailable")
        assert not loaded
        page.goto(path+"#"+passcode)
        page.locator("#profile134").wait_for()
        assert page.url==path
        assert not loaded
        fit()
        check_storage()
        assert page.locator(".rd-outcome").all_text_contents()==["Win","Loss","Draw"]
        assert page.locator(".rd-mini").count()==3
        for i,(src,dst) in enumerate([("h5","f7"),("d4","f3"),("c2","b3")]):
            article=page.locator(".rd-card").nth(i)
            article.locator("button").first.click()
            review_done()
            assert page.input_value("#reviewEngine132")=="lite"
            assert "ChessDir Reviewer" in page.input_value("#reviewPGN")
            assert page.locator("#reviewPGN").evaluate("t=>t.readOnly")
            for id in ("first71","last71","flip70","eval71"):
                page.click("#"+id)
            if width>900 and i==0:
                assert not any(s.endswith("19-single.wasm") for s in loaded)
                page.click("#edit70")
                page.select_option("#reviewEngine132","full")
                page.select_option("#reviewLines123","2")
                page.click("#reviewStart")
                review_done("Full")
                assert any(s.endswith("19-single.wasm") for s in loaded)
            page.click("#retryReview")
            page.locator(".rd-board").wait_for()
            fit()
            page.click(".rd-hint")
            expect(page.locator(".rd-clue")).to_be_visible()
            def play(a,b):
                for square in [a,b]: page.click(f".rd-board [data-square='{square}']")
            if i==0:
                play("a2","a3")
                expect(page.locator(".rd-status")).to_have_attribute("data-state","retry")
                page.click(".rd-reset")
                play("c4","f7")
                expect(page.locator(".rd-status")).to_have_attribute("data-state","solved")
                page.click(".rd-reset")
            play(src,dst)
            expect(page.locator(".rd-status")).to_have_attribute("data-state","solved")
            check_storage()
            page.click("#back134")
        page.locator(".rd-card").last.locator("button").last.click()
        page.click("#switch134")
        page.locator("#reviewHost").wait_for()
        page.click("#leave134")
        expect(page.locator("#gateTitle134")).to_have_text("Signed out")
        assert not page.is_visible("#reviewHost")
        check_storage()
        page.goto(path+"#"+passcode)
        page.locator("#profile134").wait_for()
        page.reload()
        expect(page.locator("#gateMsg134")).to_contain_text("complete private link")
        check_storage()
        assert checks.count(True)>=2
        assert not denied and not errors,(denied,errors)
        print("PASS: expiry, history, isolated engine, puzzles, sign out and re-entry",width,flush=True)
    except Exception:
        print("Browser state",page.locator("body").inner_text()[:700],errors,denied,flush=True)
        raise
    finally: ctx.close()

if __name__=="__main__":
    server=ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory=str(root)))
    Thread(target=server.serve_forever,daemon=True).start()
    host="127.0.0.1:"+str(server.server_port)
    base="http://"+host
    try:
        with sync_playwright() as pw:
            for engine,width in [(pw.chromium,1280),(pw.webkit,390)]:
                browser=engine.launch()
                try: run(browser,width)
                finally: browser.close()
    finally: server.shutdown()
