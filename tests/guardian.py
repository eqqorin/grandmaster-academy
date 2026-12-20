import os
import json
from playwright.sync_api import sync_playwright,expect
pool=json.load(open("assets/problems.json"))
with sync_playwright() as p:
 b=p.webkit.launch() if os.getenv('WEBKIT') else p.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=['--no-sandbox'])
 a=b.new_page(viewport={'width':390,'height':844})
 a.on('pageerror',lambda e:print('error',e))
 a.set_default_timeout(9000)
 a.route("https://*.supabase.co/**",lambda r:r.abort())
 a.goto("http://127.0.0.1:8105/")
 a.evaluate("navigator.serviceWorker.ready.then(()=>true)")
 a.wait_for_function('navigator.serviceWorker.controller!==null')
 keys=a.evaluate("caches.keys()")
 assert any(k.endswith(':79') for k in keys),keys
 a.context.set_offline(True)
 a.reload()
 a.evaluate("page('paths')")
 a.click("#campaign78")
 expect(a.locator('.kingdom-card')).to_have_count(7)
 a.click('.guardian button')
 expect(a.locator("#campaignClock")).to_be_visible()
 for j in range(5):
  key=a.inner_text("#level").split()[1]
  moves=next(row[2] for row in pool if row[0]==key)
  for move in moves[::2]:
   for square in (move[:2],move[2:4]):
    a.click('#studyBoard [aria-label^="'+square+'"]')
   if len(move)>4:a.click('#promote button:has-text("='+move[4].upper()+'")')
  a.click("#continue")
 a.evaluate("page('progress')")
 expect(a.locator("#metrics")).to_contain_text('Defeat the weekly guardian · 5/5')
 a.click('button:text-is("Claim 100 XP")')
 xp=a.evaluate("academyScore().xp")
 a.reload()
 a.evaluate("page('progress')")
 expect(a.locator('button:text-is("Claim 100 XP")')).to_have_count(0)
 assert a.evaluate("academyScore().xp")==xp
 a.click('button:has-text("Play the daily trio")')
 expect(a.locator("#campaignClock")).to_be_hidden()
 for j in range(3):
  key=a.inner_text("#level").split()[1]
  moves=next(row[2] for row in pool if row[0]==key)
  for move in moves[::2]:
   for square in (move[:2],move[2:4]):
    a.click('#studyBoard [aria-label^="'+square+'"]')
   if len(move)>4:a.click('#promote button:has-text("='+move[4].upper()+'")')
  a.click("#continue")
 a.evaluate("page('progress')")
 a.click('button:text-is("Claim 15 XP")')
 expect(a.locator('#metrics')).to_contain_text('Daily trio claimed')
 print('PASS offline reload, all five guardian positions, persistent weekly reward',xp)
