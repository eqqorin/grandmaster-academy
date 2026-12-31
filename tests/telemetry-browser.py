"""Browser smoke test. Static, loopback only. No Academy account needed."""
from functools import partial
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import threading
from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


with ThreadingHTTPServer(('127.0.0.1',0), partial(Handler,directory='.')) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = 'http://127.0.0.1:'+str(server.server_port)
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--disable-gpu', '--disable-dev-shm-usage'])
    for width in [390,1440]:
        page = browser.new_page(viewport={'width':width,'height':850})
        page.set_default_timeout(60000)
        page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(url+'/') else route.abort())
        page.goto(url+'/robots.txt')
        page.evaluate("""async () => {
          document.body.innerHTML = '<main style="max-width:100%;background:#111;color:#eee"></main>';
          const { mountStats } = await import('/src/engine/adminStats.js');
          const rows = [600,1400].map(tier_min=>({tier_min,tier_max:tier_min+199,
            engine_version:'gma-engine-v1.1-smp-tb',bot_persona:'Positional Strategist',games:40,
            win_rate:.5,draw_rate:.25,loss_rate:.25,acpl:18,estimated_elo:1712}));
          await mountStats(document.querySelector('main'),async()=>rows, null,()=>true);
        }""")
        assert page.locator('tbody tr').count()==2
        page.locator('select').select_option('1400')
        assert page.locator('tbody tr').count()==1
        assert '1400–1599' in page.locator('tbody tr').inner_text()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.evaluate("""async () => {
          const { mountStats } = await import('/src/engine/adminStats.js');
          const host=document.querySelector('main');
          host.replaceChildren();
          await mountStats(host,async()=>[], null,()=>false);
          if (host.children.length) throw Error('Stale admin panel');
        }""")
        if width==1440:
            value=page.evaluate("""async () => {
              const e=await import('/src/engine/engineAdapter.js?postgame');
              const {collect}=await import('/src/engine/telemetry.js');
              const {DEFAULT_POSITION:fen}=await import('/assets/chess.mjs');
              const ready=await e.init({engineId:'gma-engine',threads:1});
              try {
                const g=await e.analyzePosition(fen,{depth:2,movetime:2000});
                const pairs=[];
                await collect([{fen,reference:{engineId:'Stockfish 19 Lite',bestMove:'e2e4',scoreCp:1500,depth:16}}],
                  '1-0',e,(_,p)=>pairs.push(p),()=>true);
                return {id:g.engineId,ready,pairs:pairs.length};
              } finally { e.terminate(); }
            }""")
            assert value['pairs']==1 and value['ready']['nnue'] and value['id'].startswith('gma-engine-'),value
            print('Real worker comparison',value)
        print('Admin table, filter, session removal and viewport OK',width)
        page.close()
    browser.close()
    server.shutdown()
