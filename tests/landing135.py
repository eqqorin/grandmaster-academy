"""Check public links and responsive layout without outbound network requests."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

def check(engine, base):
    browser = engine.launch()
    ctx = browser.new_context(service_workers="block",reduced_motion="reduce", locale="en-US")
    url = "https://www.reddit.com/r/GrandmasterAcademy/"
    def intercept(route):
        if route.request.url.startswith(base):
            return route.continue_()
        if route.request.url == url:
            return route.fulfill(content_type="text/html",body="<title>Community</title>")
        return route.abort()
    ctx.route("**/*",intercept)
    ctx.route_web_socket("**/*", lambda w:w.close())
    page = ctx.new_page()
    page.set_default_timeout(7500)
    try:
        page.goto(base)
        links = page.locator("#landing86 .info131 a")
        expect(links).to_have_count(5)
        expect(links).to_have_text(["About","Game demo","Privacy","Terms","Reddit"])
        page.evaluate("document.fonts.ready")
        for width in (1280, 1155, 1024, 981, 901, 860, 851, 821, 820, 796, 776, 768, 731, 730, 430, 390, 360, 320):
            page.set_viewport_size({"width":width,"height":890})
            page.evaluate("new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(1))))")
            coords = links.evaluate_all("""list => list.map(el => {
              const r = el.getBoundingClientRect();
              const style = getComputedStyle(el);
              const text = Array.from(el.childNodes).find(n=>n.nodeType===3 && n.textContent.trim());
              const range = document.createRange(); range.selectNodeContents(text);
              const bounds = range.getBoundingClientRect();
              return {left:r.left,right:r.right,mid:r.top+r.height/2,h:r.height,
                      text:bounds.top+bounds.height/2, font:[style.fontSize,style.fontWeight,style.lineHeight]};
            })""")
            print(engine.name, width, [(round(c["left"]),round(c["mid"])) for c in coords], flush=True)
            assert all(c["h"]>=43.9 and c["left"]>=0 and c["right"]<=width+1 for c in coords),coords
            assert all(c["font"]==coords[0]["font"] for c in coords),coords
            for a,b in zip(coords,coords[1:]):
                if abs(a["mid"]-b["mid"])<1:
                    assert abs(a["text"]-b["text"])<1.5 and b["left"]>=a["right"]+7,coords
                else:
                    assert width<390 and b is coords[-1] and b["mid"]-a["mid"]>=43,coords
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        link=links.last
        expect(link).to_have_attribute("href",url)
        expect(link).to_have_attribute("rel","noopener noreferrer")
        with ctx.expect_page() as tab:
            link.click()
        popup=tab.value
        popup.wait_for_url(url)
        assert popup.evaluate("window.opener===null")
        popup.close()
        assert page.url==base
        print("PASS: Reddit navigation, alignment and tap sizes",engine.name,flush=True)
    finally: browser.close()

if __name__=="__main__":
    root=Path(__file__).resolve().parents[1]
    server=ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory=str(root)))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            for engine in (pw.chromium,pw.webkit):
                check(engine,f"http://127.0.0.1:{server.server_port}/")
    finally:
        server.shutdown()
        server.server_close()
