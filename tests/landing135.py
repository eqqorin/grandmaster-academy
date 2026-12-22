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
    targets = {
      "Reddit": "https://www.reddit.com/r/GrandmasterAcademy/",
      "Discord": "https://discord.gg/VrzUCNQnGS",
      "TikTok": "https://www.tiktok.com/@eqqorin",
      "Facebook": "https://www.facebook.com/people/Grandmaster-Academy/61597943518795/",
      "YouTube": "https://www.youtube.com/@Eqqorin"
    }
    def intercept(route):
        if route.request.url.startswith(base):
            return route.continue_()
        if route.request.url in targets.values():
            return route.fulfill(content_type="text/html",body="<title>Community</title>")
        return route.abort()
    ctx.route("**/*",intercept)
    ctx.route_web_socket("**/*", lambda w:w.close())
    page = ctx.new_page()
    page.set_default_timeout(7500)
    try:
        page.goto(base)
        links = page.locator("#landing86 .info131 a")
        socials = page.locator("#landing86 .social136 a")
        expect(links).to_have_text(["About","Game demo","Privacy","Terms"])
        expect(socials).to_have_text(list(targets))
        page.evaluate("document.fonts.ready")
        def measure_rows():
            return page.locator("#landing86 .linkRows136 a").evaluate_all("""list => list.map(el => {
              const r = el.getBoundingClientRect();
              const style = getComputedStyle(el);
              const label = el.querySelector('span') || el;
              const range = document.createRange(); range.selectNodeContents(label);
              const bounds = range.getBoundingClientRect();
              return {left:r.left,right:r.right,mid:r.top+r.height/2,h:r.height,tl:bounds.left,tr:bounds.right,
                      text:bounds.top+bounds.height/2, font:[style.fontSize,style.fontWeight,style.lineHeight]};
            })""")
        def check_row(coords, gap, min_width=0):
            assert all(c["right"]-c["left"]>=min_width for c in coords),(width,coords)
            assert all(c["h"]>=43.9 and c["left"]>=0 and c["right"]<=width+1 for c in coords),(width,coords)
            assert all(c["font"]==coords[0]["font"] for c in coords),coords
            for a,b in zip(coords,coords[1:]):
                assert abs(a["mid"]-b["mid"])<1 and abs(a["text"]-b["text"])<1.5,(width,coords)
                assert b["left"]>=a["right"]-0.5 and b["tl"]>=a["tr"]+gap,(width,coords)
            return coords[0]["mid"]
        for width in (1440, 1280, 1210, 1155, 1142, 1138, 1137, 1136, 1135, 1134, 1100, 1024, 981, 901, 860, 851, 821, 820, 796, 776, 768, 731, 730, 515, 492, 485, 484, 483, 482, 481, 480, 430, 390, 375, 360, 340, 320):
            page.set_viewport_size({"width":width,"height":890})
            page.evaluate("new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(1))))")
            # Both rows must be measured in the same frame while the board resizes.
            boxes=measure_rows()
            assert len(boxes)==len(targets)+4
            row,info=boxes[:len(targets)],boxes[len(targets):]
            mid=check_row(row,3,min_width=43.9)
            other=check_row(info,8)
            assert other-mid>=43 and other-info[0]["h"]/2 >= mid+row[0]["h"]/2-0.1,(width,boxes)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            print(engine.name,width,"aligned, center",round(mid), flush=True)
        for i,(name,url) in enumerate(targets.items()):
            for group in (socials,page.locator("footer .social136 a")):
                expect(group.nth(i)).to_have_attribute("href",url)
                expect(group.nth(i)).to_have_attribute("rel","noopener noreferrer")
                expect(group.nth(i)).to_have_attribute("target","_blank")
            with ctx.expect_page() as tab:
                socials.nth(i).click()
            popup=tab.value
            popup.wait_for_url(url)
            assert popup.evaluate("window.opener===null")
            popup.close()
            assert page.url==base
            print("PASS: Social link",engine.name,name,flush=True)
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
