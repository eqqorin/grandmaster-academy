"""Serve the real admin module and worker at localhost with a disposable RPC."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
# Import the exact version from the app shell. Only the two outside module
# dependencies (account, gallery/RPC) are stubbed in this isolated page.
revision = (root/"index.html").read_text().split('src="fair126.js?v=')[1].split('"')[0]
assert revision == "133"
shell = """<!doctype html><meta charset="utf-8">
<details id="adminPanel" open><summary>Admin</summary><button id="openFair126">Fair play</button></details>
<dialog id="fair126"></dialog><script type="module" src="./fair126.js?v=133"></script>"""
stub = """
export function renderBoard(){}
let result;
const moves=("e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 "+
  "f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3 c6b8 d2d4 b8d7 "+
  "b1d2 c8b7 b3c2 f8e8 d2f1 e7f8 f1g3 g7g6 a2a4 c7c5 "+
  "d4d5 d8c7").split(" ");
export async function rpc(name,{op,payload}) {
  if (name!=="academy_fair126") throw Error("Unexpected endpoint");
  if(op==="game")return {moves};
  if(op==="scan"){
    result=window.saved=payload;
    return {ok:true};
  }
  if(op!=="dashboard")throw Error("Unexpected action");
  const stats=side=>result?{scan:result[side],engine:result.engine}:{};
  const game={id:"sample",stamp:"2026-12-22T00:00:00Z",white:"Sample A",black:"Sample B",
    seconds:600,inc:0,result:"1-0",reason:"Test",plies:moves.length,flags:[],w:stats("white"),b:stats("black")};
  const old={engine:"legacy",scan:{checked:6,matched:2}};
  return {total:2,pending:0,puzzleCount:0,puzzles:[],count:2,
    games:[game,{...game,id:"prior",white:"Sample C",w:old,b:old}]};
}"""

class Fixture(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_GET(self):
        path = urlsplit(self.path).path
        content = {"/":shell, "/account.js":"export const signedIn=()=>true;", "/gallery.js":stub}.get(path)
        if content is None:
            return super().do_GET()
        self.send_response(200)
        self.send_header("Content-Type", ("text/html" if path=="/" else "text/javascript")+";charset=utf-8")
        self.end_headers()
        self.wfile.write(content.encode())

server = ThreadingHTTPServer(("127.0.0.1",0), partial(Fixture,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
origin = "http://127.0.0.1:%d/"%server.server_port
try:
    with sync_playwright() as pw:
        for engine,width in [(pw.chromium,1280),(pw.webkit,390)]:
            browser=engine.launch()
            try:
                ctx=browser.new_context(viewport={"width":width,"height":844},service_workers="block")
                seen=[]
                def route(r):
                    if not r.request.url.startswith(origin):
                        return r.abort()
                    seen.append(urlsplit(r.request.url).path)
                    r.continue_()
                ctx.route("**/*",route)
                p=ctx.new_page()
                errors=[]
                p.on("pageerror",lambda error:errors.append(str(error)))
                p.goto(origin)
                p.click("#openFair126")
                expect(p.locator(".game126")).to_have_count(2)
                assert not any("stockfish" in path for path in seen)
                p.locator(".game126").last.locator("summary").click()
                expect(p.locator(".game126").last).to_contain_text("Stockfish 10 (previous)")
                p.locator(".game126").first.locator("summary").click()
                p.get_by_role("button",name="Compare moves").click()
                expect(p.locator("#fair126 [role=status]")).to_contain_text("1 game scanned.",timeout=40000)
                saved=p.evaluate("window.saved")
                assert saved["engine"]=="stockfish-19.0.2-lite-single" and saved["depth"]==9
                assert set(saved)=={"id","engine","depth","white","black"}
                for side in ["white","black"]:
                    assert set(saved[side])=={"matched","checked","critical","criticalMatched"}
                    assert 0<=saved[side]["matched"]<=saved[side]["checked"]<=18
                expect(p.locator(".game126").first).to_contain_text("Stockfish 19 Lite")
                expect(p.locator("#fair126")).to_contain_text("No automatic penalties")
                assert "/assets/sf19/stockfish-19-lite-single.wasm" in seen
                assert not any(x.endswith(("/stockfish.js","/stockfish-19-single.wasm")) for x in seen)
                assert not errors,errors
                print(engine.name, width, "manual fair play comparison passed", saved)
            finally: browser.close()
finally:
    server.shutdown()
    server.server_close()
