import os
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=['--no-sandbox'])
 a=b.new_page(service_workers='block')
 a.route('https://*.supabase.co/**',lambda r:r.abort())
 a.set_default_timeout(3500)
 errors=[]
 a.on("pageerror",lambda e:errors.append(str(e)))
 member_open(a,'http://127.0.0.1:8105/')
 for width in (390,1280,320,768):
  a.set_viewport_size(dict(width=width,height=844))
  a.wait_for_timeout(300)
  if os.getenv("SHOTS"):a.screenshot(path=f'../scratch/new{width}.jpg',full_page=True)
  assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  if width<721:
   a.click('[data-destination=more]')
   if os.getenv("SHOTS"):a.screenshot(path=f'../scratch/menu{width}.jpg')
   a.fill('#tools62 input','rush')
   expect(a.locator('#nav button:visible')).to_have_count(1)
   a.click('#nav [data-page=rush]')
   expect(a.locator('#rush')).to_be_visible()
   a.click('[data-destination=more]')
   a.keyboard.press('Escape')
   expect(a.locator('#tools62')).to_be_hidden()
   a.click('[data-destination=home]')
  else:
   a.click('[data-icon=search]')
   expect(a.locator('#tools62 input')).to_be_focused()
   a.fill('#tools62 input','rush')
   a.click('#nav [data-page=rush]')
   expect(a.locator('#rush')).to_be_visible()
   a.click('.homeLink77')
  expect(a.locator('#dashboard62')).to_be_visible()
 assert not errors,errors
 print("PASS mobile and desktop tools")
 a.set_viewport_size(dict(width=390,height=844))
 pages=a.locator('#nav [data-page]:not([data-page=home])').evaluate_all('items=>items.map(item=>item.dataset.page)')
 assert len(pages)==len(set(pages))==42
 assert not set(pages).intersection({"streams","adventure","rivalry","realm","groups66"})
 assert 'hall' not in pages and not a.locator('#hall,[data-page=hall]').count()
 for target in pages:
  a.click('[data-destination=more]')
  a.click('#nav details:has([data-page="'+target+'"]) summary')
  a.click('#nav [data-page="'+target+'"]')
  expect(a.locator('#'+target)).to_be_visible()
  expect(a.locator('#tools62')).to_be_hidden()
  a.click('[data-destination=home]')
 for target in ['sprint','rush','gameReview']:
  expect(a.locator(':is(#dashboard62,#home) [data-go="'+target+'"]')).to_have_count(0)
 for target in ['online','tactics','arena']:
  a.click(':is(#dashboard62,#home) [data-go="'+target+'"]')
  expect(a.locator('#'+target)).to_be_visible()
  a.click('[data-destination=home]')
 assert not errors,errors
 a.click('#dashboard62 [data-go=tactics]')
 a.click('#tactics [data-go=lab]')
 expect(a.locator('#lab')).to_be_visible()
 print("PASS every drawer link and home shortcut")
