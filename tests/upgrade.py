"""Serve the previous worker first, then upgrade without clearing the browser."""
import os,subprocess,http.server,threading,time
from playwright.sync_api import sync_playwright
legacy=os.getenv('FROM_CACHE','95')
previous={'95':'f14e5e68030dce8dcd5caacecd5caa59214700bf','94':'57439f537c445db31ca1ceb8624008219cc98d7e','93':'b6895bc61eefd1bd1a1bb936d0a82eb84b0d0978','92':'48906a51a27000a114f37a1d20f82945544813d0','91':'241c8a00d2d587c181aed2bf37f9f0f5393a3835','90':'3d81edbac767f07192c381720c5fd2d21d1720d4','89':'4ea83020423ee86573bfb0a4bf38ad6ffd08555f','88':'6e26d00573d34bbf1a1d8e9d15f3da6bb91ee481','87':'ba8f237835650b33774da2b34cc2a0f9c9353f9c','86':'fddf283f8db54cc7c81dd75a5061eaa7c19a1b08','85':'d584343b9925f510cdfe99ca30c9aa70929f073d','84':'033a3c70571354419615b3f01965f26d4bb65194','83':'ed6cc34e9ac91f4114777274717361378642b865','82':'7a4daa75ffa46a166198355097e7ef2cb9a42255','81':'662104856db30ee69a849d43fd052abd89151c42','80':'6dc2c8476e6ba9536567626d79ab53eff87fe7a7','79':'1c6bb6861e68c501ddc8cfac7003abc706dc6079','78':'1d58619bebf0f177a5ad0f0e688f79d2f81f21e5','77':'03c7e07e01d87eea5f372e39ba73bcdfcb6eeea7','76':'3d6d69d3fdd1f9280304a165f88ec95e74ac3f18','75':'8807e9f2c04aad4349ed7a238fd0ed93c1bd3bcf','74':'375ef65c5dfce84ce7b2dce18cff38dd66eb8ec3','73':'86afe5e27a25dc19be4b676826e16cbf62070420','72':'30b518dd753976ffcfb32e734facb8548a75821f','71':'4868c4db6214fab934b88abdd9a8172c0abf2964','70':'436217e42d631f5de950da2fcbc68c7357c0eef3','69':'1ea31166daa744f5b18f764b4ba9aa16f700a162','68':'f2711aad8117a43dc09b3b39c6d3daffc04ac82b','67':'0c94938bb5bff7f61e251eb82add0215a764aaf9','66':'e4b9b395f7d6c2da3d874dbafcca542291bc9371','64':'81e72846584e02c0e177b2813d39d65872bba900','65':'808667a4e3f8b521efb8a3f791c6df5caddb62dc'}
old=subprocess.check_output(['git','show',previous[legacy]+':sw.js'])
# Exercise the real previous document and assets in the older cache, not just its worker.
legacy_files={file:subprocess.check_output(['git','show',previous[legacy]+':'+file]) for file in
    ('index.html','mate.js','openings.js','academy.css','review.js','entry.js','navigation.js','premove.js','arena.js','appearance.js','online.js','boards.js','community.js','study.js','daily.js','ui68.js','profile68.js','match.js','lessons68.js','practice.js','hub.js')} if legacy in ('69','70','71','72','73','74','75','76','77','78','79') else {}
if legacy in ('80','81','82','83','84','85','86','87','88','89','90','91','92','93','94','95'):
    names=subprocess.check_output(['git','ls-tree','-r','--name-only',previous[legacy]]).decode().splitlines()
    for file in names:
        if file.endswith(('.js','.css','.html')) and not file.startswith(('tests/','assets/','supabase/')) and file!='sw.js':
            legacy_files[file]=subprocess.check_output(['git','show',previous[legacy]+':'+file])
if legacy=='79':
    for file in ['lobby.js','lobby.css','gallery.js','players.js','realms.js','rush.js','sprint.js','coach.js','pieces.js']:
        legacy_files[file]=subprocess.check_output(['git','show',previous[legacy]+':'+file])
if legacy in ('78','79'):
    for file in ['dashboard.js','games78.js','clocks.js','activity.js','training.js','home.css','views.css','academy.js']:
        legacy_files[file]=subprocess.check_output(['git','show',previous[legacy]+':'+file])
if legacy=='77':
    for file in ['home.css','academy.js','activity.js']:
        legacy_files[file]=subprocess.check_output(['git','show',previous[legacy]+':'+file])
if legacy in ('74','75'):
    legacy_files['live-input.js']=subprocess.check_output(['git','show',previous[legacy]+':live-input.js'])
if legacy=='75':
    for file in ['academy.js','catalog.js','rush.js']:
        legacy_files[file]=subprocess.check_output(['git','show',previous[legacy]+':'+file])
class Server(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        if self.path=='/?simulate_stall':
            time.sleep(20)
            return
        file=self.path.split('?')[0].strip('/') or 'index.html'
        if old and file in legacy_files:
            self.send_response(200)
            self.send_header('Content-Type',self.guess_type(file))
            self.end_headers()
            self.wfile.write(legacy_files[file])
        elif self.path=='/sw.js' and old:
            self.send_response(200)
            self.send_header('Content-Type','application/javascript')
            self.end_headers()
            self.wfile.write(old)
        else:
            try: super().do_GET()
            except (BrokenPipeError,ConnectionResetError):
                # A replaced worker can cancel a prefetch during activation.
                print("Request interrupted",self.path,flush=True)
http.server.ThreadingHTTPServer.request_queue_size=128
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.webkit.launch() if os.getenv("WEBKIT") else pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--host-resolver-rules=MAP *.supabase.co ~NOTFOUND'])
 a=b.new_page()
 pending=set()
 errors=[]
 a.on("request",lambda r:pending.add(r))
 a.on("requestfinished",lambda r:pending.discard(r))
 a.on("requestfailed",lambda r:pending.discard(r))
 a.on("pageerror",lambda e:errors.append(str(e)))
 def reload_page():
    a.wait_for_load_state("networkidle")
    try:
        a.reload()
    except Exception:
        print("Pending paths",[r.url.split("?")[0] for r in pending],flush=True)
        raise
    wait_member(a)
    assert not errors,errors
 # In Chromium block the real API at DNS level. Playwright routing disables the
 # HTTP cache and can interfere with worker-driven navigation during reloads.
 if os.getenv("WEBKIT"):a.route('https://*.supabase.co/**',lambda r:r.abort())
 from member_fixture import install,wait_member
 if legacy in ('81','82','83','84','85','86','87','88','89','90','91','92','93','94','95'):install(a)
 a.goto('http://127.0.0.1:'+str(server.server_port)+'/')
 if legacy in ('81','82','83','84','85','86','87','88','89','90','91','92','93','94','95'):
    wait_member(a)
    assert 'v'+legacy in a.locator('footer').inner_text()
 a.evaluate("navigator.serviceWorker.ready.then(()=>true)")
 assert a.evaluate("v=>caches.keys().then(k=>k.some(x=>x.endsWith(':'+v)))",legacy)
 if legacy=='79':
    assert 'v79' in a.locator('footer').inner_text()
    assert a.locator('#campaign78').count()==1
 if legacy=='78':
    assert 'v78' in a.locator('footer').inner_text()
    assert a.locator('#quick79').count()==0
 if legacy=='77':
    assert 'v77' in a.locator('footer').inner_text()
    assert a.locator('#demo77 span').count()==64
 if legacy=='76':
    assert 'v76' in a.locator('footer').inner_text()
    assert a.locator('#dashboard62 .quickPath62 button').count()==4
 if legacy=='75':
    assert 'v75' in a.locator('footer').inner_text()
    assert a.locator('#dashboard62 .shortcuts62').count()==1
 if legacy=='74':
    assert 'v74' in a.locator('footer').inner_text()
    assert a.locator('script[src="online.js?v=74"]').count()==1
    assert a.locator('#hall').count()==1
 if legacy=='73':
    assert 'v73' in a.locator('footer').inner_text()
    assert a.locator('script[src="online.js?v=73"]').count()==1
 if legacy=='72':
    assert 'v72' in a.locator('footer').inner_text()
    assert a.locator('script[src="online.js?v=72"]').count()==1
 if legacy=='71':
    assert 'v71' in a.locator('footer').inner_text()
    assert a.locator('script[src="online.js?v=69"]').count()==1
 if legacy=='70':
    assert 'v70' in a.locator('footer').inner_text()
    assert a.locator('#drawer71').count()==0
 if legacy=='69':
    assert a.locator('#reviewGraph').count()==1
    assert 'v69' in a.locator('footer').inner_text()
 if legacy=='90':
    assert a.input_value('#themeChoice')=='amethyst'
 a.evaluate("localStorage.setItem('gm-ui-mode','light')")
 old=None
 install(a)
 a.evaluate('navigator.serviceWorker.ready.then(r=>r.update()).then(()=>true)')
 # A promise-valued expression can return before the worker has claimed the page.
 deadline=time.monotonic()+45
 while not a.evaluate("""async () => {
    const r=await navigator.serviceWorker.getRegistration();
    const keys=await caches.keys();
    return r.active?.state==="activated" && !r.installing && !r.waiting &&
       navigator.serviceWorker.controller===r.active && keys.length===1 && keys[0].endsWith(':96');
 }"""):
    assert time.monotonic()<deadline, "Updated worker did not take control"
    a.wait_for_timeout(150)
 reload_page()
 assert a.evaluate("localStorage.getItem('gm-ui-mode')") in (('light',) if legacy in ('81','82','83','84','85','86','87','88','89','90','91','92','93','94','95') else (None,'dark'))
 assert a.input_value('#themeChoice')=='forest'
 assert a.locator('#drawer71').count()==1
 a.wait_for_selector('#puzzle78 span')
 assert a.locator('#puzzle78 span').count()==64
 assert a.locator('#campaign78').count()==0 and a.locator('#mentor80').count()==1
 assert a.locator('#quick79 button').count()==12
 assert a.locator('#navChoice').count()==0
 assert a.locator('#reviewGraph').count()==0
 assert a.locator('#dashboard62 .shortcuts62').count()==0
 assert a.locator('script[src="review.js?v=94"]').count()==1
 assert not a.locator("#banner68,#year,#sprint,[data-page=ghost],[data-page=variants],[data-page=rescueGame],[data-page=vision],[data-page=creator],[data-page=road],[data-page=course],#showmatch,#championship,#teamBoss,[data-page=chessDNA],[data-page=retryGames]").count()
 assert a.evaluate(r"""async () => {
    const keys=await caches.keys();
    if(keys.length!==1 || !keys[0].endsWith(':96'))return false;
    const files=await (await caches.open(keys[0])).keys();
    return files.some(req=>req.url.endsWith('/voice96.js?v=96')) && !files.some(req=>/\/(match|sprint)\.js$/.test(new URL(req.url).pathname));
 }""")
 assert a.locator('#hall').count()==0 and a.locator('#learnPanel').count()==1
 assert a.locator('#reviewSummary [data-filter=Blunder]').count()==1
 assert 'v96' in a.locator('footer').inner_text()
 assert a.locator('script[src="online.js?v=96"]').count()==1
 assert a.evaluate("performance.getEntriesByType('resource').filter(x=>x.name.includes('/online.js?')).length===1")
 for i in (1,2,1):
    a.evaluate("""n=>sessionStorage.setItem('gm-auth-tab-v1',JSON.stringify({access_token:'local',refresh_token:'fixture',user:{id:'00000000-0000-0000-0000-00000000000'+n}}))""",i)
    reload_page()
    assert a.evaluate("academyLocalProfile").endswith(str(i))
    val=a.evaluate("localStorage.getItem('gm-ui-mode')")
    assert val in (None,'dark',str(i)) or (i==1 and legacy in ('81','82','83','84','85','86','87','88','89','90','91','92','93','94','95') and val=='light'),val
    a.evaluate("n=>localStorage.setItem('gm-ui-mode',String(n))",i)
 a.goto('http://127.0.0.1:'+str(server.server_port)+'/?simulate_stall',timeout=12000)
 wait_member(a)
 assert 'v96' in a.locator('footer').inner_text()
 assert a.evaluate("academyLocalProfile").endswith('1')
 print('PASS bounded stalled navigation')
 print('PASS',legacy,'→ 96 cache migration and separate profile namespaces')
server.shutdown()
