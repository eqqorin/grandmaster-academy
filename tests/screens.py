import os
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 b=p.webkit.launch() if os.getenv('WEBKIT') else p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 a=b.new_page(service_workers='block')
 a.set_default_timeout(5000)
 errors=[]
 a.on("pageerror",lambda e:errors.append(str(e)))
 def route(r):
  data={'online':4,'profiles':12,'completed':20,'members':3,'active':None,'stats':{'wins':0,'games':0,'draws':0},'history':[],'awards':[{'month':'2026-01','place':2}],'leaders':[{'place':i,'handle':'TestUser'+str(i),'played':i,'mine':i==2,'medals':1,'points':20-i,'rating':200} for i in range(1,12)]}
  r.fulfill(json=data,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'})
 a.route('https://*.supabase.co/**',route)
 member_open(a,'http://127.0.0.1:8105/')
 for width in [390,1280,768,320]:
  a.set_viewport_size(dict(width=width,height=844))
  for k in ['home','paths','sprint','progress','watch','players','arena','online','account','lab','gameReview','library','settings','coach','review','tactics','train','book','catalog','course']:
   a.evaluate("k=>page(k)",k)
   if k in ('home','paths','progress') and width in [390,1280]:
    a.wait_for_timeout(500)
    a.screenshot(path=f'../scratch/{k}{width}.jpg')
   assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'), (k,width)
   if k=='online':
    for period in ['day','week','all']:
     a.select_option('#period',period)
     expect(a.locator('#leaders li button')).to_have_count(11)
     expect(a.locator('#leaders li button').nth(1)).to_contain_text('You')
 print('errors',errors,flush=True)
 a.evaluate("page('progress')")
 a.click("#weeklyFive80")
 expect(a.locator('#battleBanner')).to_be_visible()
 assert not errors
 print('PASS')
