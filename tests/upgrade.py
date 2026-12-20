"""Serve the previous worker first, then upgrade without clearing the browser."""
import os,subprocess,http.server,threading
from playwright.sync_api import sync_playwright
old=subprocess.check_output(['git','show','5bbcf8590a2033f4a18e3d960189c51ba49819a3:sw.js'])
class Server(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        if self.path=='/sw.js' and old:
            self.send_response(200)
            self.send_header('Content-Type','application/javascript')
            self.end_headers()
            self.wfile.write(old)
        else:super().do_GET()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.webkit.launch() if os.getenv("WEBKIT") else pw.chromium.launch(args=['--no-sandbox'])
 a=b.new_page()
 a.route('https://*.supabase.co/**',lambda r:r.abort())
 a.goto('http://127.0.0.1:'+str(server.server_port)+'/')
 a.evaluate("navigator.serviceWorker.ready.then(()=>true)")
 assert a.evaluate("caches.keys().then(k=>k.some(x=>x.endsWith(':61')))")
 a.evaluate("localStorage.setItem('gm-ui-mode','light')")
 old=None
 a.evaluate('navigator.serviceWorker.ready.then(r=>r.update()).then(()=>true)')
 a.wait_for_function("caches.keys().then(k=>k.length===1&&k[0].endsWith(':62'))")
 a.wait_for_load_state("networkidle");a.reload()
 assert a.evaluate("localStorage.getItem('gm-ui-mode')")=='light'
 for i in (1,2,1):
    a.evaluate("""n=>sessionStorage.setItem('gm-auth-tab-v1',JSON.stringify({access_token:'local',refresh_token:'fixture',user:{id:'00000000-0000-0000-0000-00000000000'+n}}))""",i)
    a.wait_for_load_state("networkidle");a.reload()
    assert a.evaluate("academyLocalProfile").endswith(str(i))
    val=a.evaluate("localStorage.getItem('gm-ui-mode')")
    assert val in (None,'dark',str(i)),val
    a.evaluate("n=>localStorage.setItem('gm-ui-mode',String(n))",i)
 print('PASS 61 → 62 cache migration and separate profile namespaces')
server.shutdown()
