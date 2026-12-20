import os
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 b=p.webkit.launch() if os.getenv('WEBKIT') else p.chromium.launch(args=['--no-sandbox'])
 a=b.new_page(service_workers='block')
 a.set_default_timeout(6500)
 errors=[]
 a.on('pageerror',lambda e:errors.append(str(e)))
 a.on('dialog',lambda d:d.accept())
 pledges=[]
 def route(r):
  data={'online':1,'profiles':2,'completed':8,'members':1,'active':0,'leaders':[dict(handle="Bravo",points=3,place=1,played=1,rating=210)],'awards':[],'stats':{'wins':0,'games':0,'draws':0},'history':[]}
  if r.request.method=='POST':
   req=r.request.post_data_json
   if req.get('pledge'):pledges.append(req['pledge'])
   data.update(dict(handle='Alpha',week='2026-12-14',previous='2026-12-07',house=pledges[-1] if pledges else None,wars=[dict(week='2026-12-14',zone='pass',house='veil',points=3,mine=0)],rivals=[dict(handle='Bravo',played=5,wins=2,draws=2,losses=1,recent=['W','L','D'])],career=dict(handle=req.get('handle') or 'Alpha',games=5,fast=4,longGames=1,mates=0,wins=2,draws=1,medals=[dict(month='2026-11-01',place=2)],joined='2026-01-01',rating=211)))
  r.fulfill(json=data,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'})
 a.route('https://*.supabase.co/**',route)
 a.goto('http://127.0.0.1:8105/')
 a.click('[data-icon=more]')
 a.click('#nav details:has([data-page=realm]) summary')
 a.click('#nav [data-page=realm]')
 a.click('[data-house=dawn]:is(button)')
 expect(a.locator('#realmContent')).to_contain_text('Your banner · Golden Dawn')
 a.click('button:text-is("Last week")')
 expect(a.locator('.zone .realmTitle').first).to_have_text('Unclaimed')
 for width in (320,390,768,1280):
  a.set_viewport_size(dict(width=width,height=850))
  for tab,match in [('wars','Violet Veil'),('rivals','2 wins'),('career','Speed specialist')]:
   a.click('[data-panel='+tab+']')
   expect(a.locator('#realmContent')).to_contain_text(match)
   assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,tab)
  a.click('[data-panel=rivals]')
  a.click('#realm button:text-is("View profile")')
  expect(a.locator('.careerCard h2')).to_have_text('Bravo')
  a.evaluate("page('online')")
  a.click('#leaders button:text-is("Bravo")')
  expect(a.locator('.careerCard h2')).to_have_text('Bravo')
 assert not errors and pledges==['dawn'],(errors,pledges)
 print('PASS territories, rivals, profiles, leaderboard links and widths')
