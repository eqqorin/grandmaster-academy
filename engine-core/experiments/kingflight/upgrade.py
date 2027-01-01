"""Test a cached production engine upgrading through the actual website service worker."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial
from threading import Thread
import subprocess
import sys
import json
import hashlib
import os
from playwright.sync_api import sync_playwright

root=Path(sys.argv[1]).resolve()
wasm='src/engine/wasm/gma_engine_bg.wasm'
old={p:subprocess.check_output(['git','show','51288e1:'+p],cwd=root) for p in ('sw.js',wasm,'vitals282.mjs')}
current=False
errors=[]

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        if len(args)>=2 and str(args[1])=='404': errors.append(str(args[0]))

    def do_GET(self):
        path=self.path.split('?')[0].lstrip('/')
        if path=='upgrade.html':
            data=b'<!doctype html><meta charset="utf-8"><title>Local engine test</title>'
        elif not current and path in old:
            data=old[path]
        else:
            return super().do_GET()
        self.send_response(200)
        self.send_header('Content-Type',self.guess_type(path))
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)

def test(page,version):
    values=page.evaluate(r"""async () => {
      const e=await import('/src/engine/engineAdapter.js');
      await e.init({threads:1});
      const moves=[];
      for (const fen of ['8/8/7p/3k4/8/8/2K5/8 b - - 0 1','8/8/8/1k6/4K3/2p5/8/8 w - - 0 1',
                         '8/8/8/8/k7/P7/2P5/7K w - - 0 1','8/k7/7p/2K1p3/8/8/8/8 b - - 0 1']) {
        const v=await e.analyzePosition(fen,{depth:1,tablebase:false,useBook:false,movetime:0});
        moves.push(v.bestMove);
      }
      const cycle = [
        "7k/8/5KQ1/8/8/8/8/8 w - - 0 1",
        "7k/8/5K2/5Q2/8/8/8/8 b - - 1 1",
        "6k1/8/5K2/5Q2/8/8/8/8 w - - 2 2",
        "6k1/8/5KQ1/8/8/8/8/8 b - - 3 2",
      ];
      const scores=[];
      const { Chess }=await import('/assets/chess.mjs');
      const game=new Chess(cycle[0]);
      const historyFens=[];
      for(let i=0;i<=8;i++){
        if(i===3||i===7||i===8){
          const r=await e.analyzePosition(game.fen(),{historyFens,depth:3,tablebase:false,useBook:false,movetime:0});
          scores.push([r.bestMove,r.mateIn,r.scoreCp]);
        }
        if(i<8){
          historyFens.push(game.fen());
          game.move(['Qf5','Kg8','Qg6+','Kh8'][i%4]);
        }
      }
      const trade=await e.analyzePosition('8/8/p7/kN6/4K3/8/8/8 b - - 0 1',
          {depth:4,tablebase:false,useBook:false,movetime:0});
      const rook=await e.analyzePosition('8/6k1/8/8/8/8/1K6/7r b - - 77 50',
          {depth:1,tablebase:false,useBook:false,movetime:0});
      e.terminate();
      const url='/src/engine/wasm/gma_engine_bg.wasm';
      const hash=async response=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await response.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
      const served=await hash(await fetch(url));
      const cached=await hash(await caches.match(url));
      const versions=(await caches.keys()).filter(k=>k.startsWith('gm-academy:')&&/:\d+$/.test(k)).map(s=>s.split(':').at(-1));
      const engine = await import('/src/engine/wasm/gma_engine.js');
      await engine.default();
      const r=engine.search_worker('5k2/pp3pp1/7p/8/3nP3/2rq1P2/3N2PP/4K2R w - - 0 30', [],8,10000,0,0,false,'',undefined,false,0);
      return {versions,moves,scores,served,cached,trade:trade.bestMove, rook:rook.bestMove, save:r.bestMove};
    }""")
    print(json.dumps(values),flush=True)
    expected=hashlib.sha256((root/wasm).read_bytes() if current else old[wasm]).hexdigest()
    assert values['cached']==values['served']==expected
    assert values['versions']==[version]
    assert values['moves']==['d5e4','e4d3','c2c4','h6h5']
    scores=values['scores']
    assert scores[0][1:]==[-1,None]
    assert values['trade']=='a6b5'
    assert values['rook']=='h1h3'
    assert values['save']==('e1f2' if current else 'h1f1')
    assert scores[1]==['g8h8',None,0]
    assert scores[2]==[None,None,0]

with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=root)) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--disable-gpu'])
        ctx=browser.new_context(viewport={'width':390,'height':844})
        page=ctx.new_page()
        page.goto('http://127.0.0.1:%s/upgrade.html'%server.server_port)
        page.evaluate("async()=>{await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;}")
        page.wait_for_function("!!navigator.serviceWorker.controller")
        test(page,'369')
        current=True
        page.evaluate("""async()=>{const reg=await navigator.serviceWorker.ready;
          window.updated=false;
          navigator.serviceWorker.addEventListener('controllerchange',()=>window.updated=true,{once:true});
          await reg.update();}""")
        page.wait_for_function("window.updated")
        page.reload()
        test(page,'370')
        ctx.set_offline(True)
        test(page,'370')
        browser.close()
    server.shutdown()
    assert not errors,errors
