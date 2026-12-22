"""Integration checks against a disposable localhost copy. No third-party traffic."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse
import re
from playwright.sync_api import sync_playwright
from member_fixture import member_open

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

def check(browser, width, full):
    ctx=browser.new_context(viewport={"width":width,"height":850},service_workers="block")
    seen=[]
    def request(route):
        url=urlparse(route.request.url)
        if url.netloc != host or route.request.method != "GET":
            return route.abort()
        if "/sf19/" in url.path: seen.append(url.path.split("/")[-1])
        route.continue_()
    ctx.route("**/*",request)
    ctx.route_web_socket("**/*",lambda ws:ws.close())
    p=ctx.new_page()
    p.set_default_timeout(25000)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    def fit():
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+2"),p.url
    for path in ["about/","terms/","privacy/","demo/"]:
        p.goto(base+path)
        p.locator("h1").wait_for()
        fit()
    p.locator("#viewer").wait_for()
    assert not seen
    assert p.input_value("#engineMode")=="lite"
    assert p.locator("#board .square").count()==64
    for i in range(3):
        p.select_option("#game",str(i))
        p.click("#analyze")
        p.locator("#evaluation").filter(has_text="Lite · Depth 8").wait_for()
        print("demo",width,i,p.inner_text("#evaluation"),flush=True)
        p.click("#last")
        assert p.locator("#analyze").is_disabled()
        assert ("checkmate" if i<2 else "repetition") in p.inner_text("#result")
        p.click("#key")
        fit()
    assert "stockfish-19-lite-single.wasm" in seen
    assert "stockfish-19-single.wasm" not in seen
    if full:
        p.select_option("#game","1")
        p.select_option("#engineMode","full")
        assert "stockfish-19-single.wasm" not in seen
        p.select_option("#depth","12")
        p.click("#analyze")
        p.locator("#evaluation").filter(has_text="Full · Depth 12").wait_for(timeout=60000)
        assert "stockfish-19-single.wasm" in seen
        p.reload()
        p.locator("#viewer").wait_for()
        assert p.input_value("#engineMode")=="lite"
    p.goto(base+"?join=1")
    p.locator("#years131").wait_for()
    assert not p.is_visible(".betaNotice") and not p.is_visible("#email")
    p.fill("#years131","13")
    p.locator("#ageGate131 button").click()
    p.locator("#email").wait_for()
    assert not p.is_visible(".betaNotice")
    p.close()
    p=ctx.new_page()
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.set_default_timeout(25000)
    member_open(p,base+"?go=gameReview")
    p.locator("#reviewStart").wait_for()
    assert p.input_value("#reviewEngine132")=="lite"
    for version in (["lite","full"] if full else ["lite"]):
        if version=="full":p.click("#edit70")
        p.select_option("#reviewEngine132",version)
        p.select_option("#reviewLines123","10")
        p.fill("#reviewPGN","1. e4 a6 2. d4 *")
        p.click("#reviewStart")
        try:
            p.locator("#reviewStatus").filter(has_text="Review complete").wait_for(timeout=60000)
        finally:
            print("review",width,version,p.inner_text("#reviewStatus"),errors,flush=True)
        assert version.capitalize() in p.inner_text("#reviewStatus")
        assert "Cached" not in p.inner_text("#reviewStatus")
        assert p.locator("#alts84 > div > p").count()==10
        p.click("#edit70")
        p.click("#reviewStart")
        p.locator("#reviewStatus").filter(has_text="Cached").wait_for()
    assert not errors,errors
    ctx.close()

if __name__=="__main__":
    server=ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory=str(Path(__file__).resolve().parents[1])))
    Thread(target=server.serve_forever,daemon=True).start()
    host="127.0.0.1:"+str(server.server_port)
    base="http://"+host+"/"
    try:
        with sync_playwright() as pw:
            for engine,width in [(pw.chromium,1280),(pw.webkit,390)]:
                browser=engine.launch()
                try: check(browser,width,engine==pw.chromium)
                finally: browser.close()
    finally: server.shutdown()
