"""Serve the previous worker first, then upgrade without clearing the browser."""
import os,subprocess,http.server,threading,time
from playwright.sync_api import sync_playwright
legacy=os.getenv('FROM_CACHE','68')
previous={'68':'f2711aad8117a43dc09b3b39c6d3daffc04ac82b','67':'0c94938bb5bff7f61e251eb82add0215a764aaf9','66':'e4b9b395f7d6c2da3d874dbafcca542291bc9371','64':'81e72846584e02c0e177b2813d39d65872bba900','65':'808667a4e3f8b521efb8a3f791c6df5caddb62dc'}
old=subprocess.check_output(['git','show',previous[legacy]+':sw.js'])
class Server(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        if self.path=='/?simulate_stall':
            time.sleep(20)
            return
        if self.path=='/sw.js' and old:
            self.send_response(200)
            self.send_header('Content-Type','application/javascript')
            self.end_headers()
            self.wfile.write(old)
        else:super().do_GET()
http.server.ThreadingHTTPServer.request_queue_size=128
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.webkit.launch() if os.getenv("WEBKIT") else pw.chromium.launch(args=['--no-sandbox','--host-resolver-rules=MAP *.supabase.co ~NOTFOUND'])
 a=b.new_page()
 # In Chromium block the real API at DNS level. Playwright routing disables the
 # HTTP cache and can interfere with worker-driven navigation during reloads.
 if os.getenv("WEBKIT"):a.route('https://*.supabase.co/**',lambda r:r.abort())
 a.goto('http://127.0.0.1:'+str(server.server_port)+'/')
 a.evaluate("navigator.serviceWorker.ready.then(()=>true)")
 assert a.evaluate("v=>caches.keys().then(k=>k.some(x=>x.endsWith(':'+v)))",legacy)
 a.evaluate("localStorage.setItem('gm-ui-mode','light')")
 old=None
 a.evaluate('navigator.serviceWorker.ready.then(r=>r.update()).then(()=>true)')
 a.wait_for_function("caches.keys().then(k=>k.length===1&&k[0].endsWith(':69'))")
 a.wait_for_load_state("networkidle");a.reload()
 assert a.evaluate("localStorage.getItem('gm-ui-mode')")=='light'
 for i in (1,2,1):
    a.evaluate("""n=>sessionStorage.setItem('gm-auth-tab-v1',JSON.stringify({access_token:'local',refresh_token:'fixture',user:{id:'00000000-0000-0000-0000-00000000000'+n}}))""",i)
    a.wait_for_load_state("networkidle");a.reload()
    assert a.evaluate("academyLocalProfile").endswith(str(i))
    val=a.evaluate("localStorage.getItem('gm-ui-mode')")
    assert val in (None,'dark',str(i)),val
    a.evaluate("n=>localStorage.setItem('gm-ui-mode',String(n))",i)
 a.goto('http://127.0.0.1:'+str(server.server_port)+'/?simulate_stall',timeout=12000)
 assert 'v69' in a.locator('footer').inner_text()
 assert a.evaluate("academyLocalProfile").endswith('1')
 print('PASS bounded stalled navigation')
 print('PASS',legacy,'→ 69 cache migration and separate profile namespaces')
server.shutdown()
