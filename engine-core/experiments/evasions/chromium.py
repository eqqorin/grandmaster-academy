"""Benchmark a single real browser worker using the next 96 eligible positions."""
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from functools import partial
from tempfile import TemporaryDirectory
from statistics import median
import hashlib
import json
import os
import sys
import shutil
from playwright.sync_api import sync_playwright

here=Path(__file__).resolve().parent
hashes=json.loads((here/'builds.json').read_text())
puzzles=json.loads((here.parents[2]/'assets/problems.json').read_text())
fens=[p[1] for p in puzzles if p[4]!='mateIn1' and sum(c.isalpha() for c in p[1].split()[0])>=18][48:144]
if len(fens)!=96 or len(set(fens))!=96:
    raise ValueError('Test set changed')

worker="""
onmessage = async ({data:fens})=>{
  try {
    const apis = [];
    for (const tag of ['before','after']) {
      const api=await import('/'+tag+'/wasm/gma_engine.js');
      await api.default();
      apis.push(api);
    }
    const runs={};
    for (const budget of [1000,12000]){
      const times=[[],[]];
      for (let round=-1;round<4;round++) {
        for (const [i,fen] of fens.entries()) {
          const pair=[];
          for (const side of ((round+i)&1) ? [1,0] : [0,1]){
            const start=performance.now();
            const {bestMove,scoreCp,mateIn,pv,nodes,depth}=apis[side].search_worker(
              fen,[],64,10000,budget,0,false,'',undefined,false,0);
            const wall=performance.now()-start;
            if (round>=0) times[side].push(wall);
            pair.push(JSON.stringify([bestMove,scoreCp,mateIn,pv,nodes,depth]));
          }
          if(pair[0]!==pair[1])throw Error('Search difference at '+fen);
        }
      }
      runs[budget]=times;
    }
    postMessage({runs});
  } catch(e) { postMessage({error:String(e)}); }
};
"""

class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

with TemporaryDirectory() as tmp:
    root=Path(tmp)
    for key,src in zip(('before','after'),map(Path,sys.argv[1:]),strict=True):
        if hashlib.sha256((src/'wasm/gma_engine_bg.wasm').read_bytes()).hexdigest()!=hashes[key+'_wasm']:
            raise ValueError(key)
        shutil.copytree(src/'wasm',root/key/'wasm')
        shutil.copyfile(src/'sharedTable.js',root/key/'sharedTable.js')
    (root/'index.html').write_text('<!doctype html><title>Worker test</title>')
    (root/'bench.js').write_text(worker)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=root)) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--disable-gpu'])
            page=browser.new_page()
            page.goto('http://127.0.0.1:%s/'%server.server_port)
            result=page.evaluate("""fens=>new Promise((resolve,reject)=>{
               const worker=new Worker('/bench.js',{type:'module'});
               worker.onmessage=({data})=>{worker.terminate();resolve(data)};
               worker.onerror=e=>reject(Error(e.message));
               worker.postMessage(fens);
            })""",fens)
            result['browser']=browser.version
            browser.close()
        server.shutdown()
    if 'error' in result:
        raise ValueError(result['error'])
    for budget,pair in result['runs'].items():
        if not all(len(a)==384 for a in pair):
            raise ValueError(budget)
        result[budget]=dict(median_ms=[round(median(a),3) for a in pair],
                            total_ms=[round(sum(a),3) for a in pair],
                            saved_percent=round(100*(1-sum(pair[1])/sum(pair[0])),2))
    result['runs']={k:[[round(x,3) for x in a] for a in pair] for k,pair in result['runs'].items()}
    print(json.dumps(result))
