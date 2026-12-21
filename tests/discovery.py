"""Local first-visit, share, study and offline checks."""
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
import json,os
from pathlib import Path
base='http://127.0.0.1:8105/'
answers={i:line[0] for i,fen,line,rating,theme in json.load(open('assets/problems.json')) if theme=='mateIn1'}
def shot(page,name):
 if os.getenv('SHOTS'):page.screenshot(path='/tmp/GMA-'+name+'.png')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=['--no-sandbox'])
 a=b.new_page(viewport=dict(width=390,height=844))
 errors=[]
 a.on('pageerror',lambda e:errors.append(str(e)))
 a.set_default_timeout(8000)
 a.route('https://*.supabase.co/**',lambda r:r.abort())
 a.add_init_script("Object.defineProperty(navigator,'share',{value:async data=>{window.payload=data}})")
 def move(board,uci):
  for s in (uci[:2],uci[2:4]):a.click('#'+board+' [data-square="'+s+'"]')
  if len(uci)==5:a.click('#promotion button:text-is("queen")')
 member_open(a,base+'puzzle/?id=0000H')
 expect(a.locator('#board button')).to_have_count(64)
 shot(a,'Daily')
 a.click('#share')
 url=a.evaluate('payload.url')
 assert url.startswith(base+'puzzle/?id=')
 key=url.split('=')[-1]
 move('board',answers[key])
 expect(a.locator('#feedback')).to_contain_text('Checkmate')
 expect(a.locator('#streak')).to_contain_text('Practice only')
 a.click('#share')
 assert a.evaluate('payload.url')==url
 member_open(a,url)
 expect(a.locator('#board button')).to_have_count(64)
 expect(a.locator('#hint,#answer')).to_have_count(0)
 move('board',answers[key])
 expect(a.locator('#feedback')).to_contain_text('Checkmate')
 a.click('#retry')
 move('board',answers[key])
 expect(a.locator('#streak')).to_contain_text('Practice only')
 member_open(a,base+'puzzle/?id=03SLJ')
 move('board','h7h8q')
 expect(a.locator('#feedback')).to_contain_text('Checkmate')
 member_open(a,base+'puzzle/?id=invalid')
 expect(a.locator('#invalid')).to_be_visible()
 for w in [320,440,768,1280]:
  a.set_viewport_size(dict(width=w,height=844))
  assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
 a.click('a[href="../?go=rush"]')
 expect(a.locator('#rush')).to_be_visible()
 a.evaluate('navigator.serviceWorker.ready.then(()=>true)')
 for _ in range(100):
  if a.evaluate('!!navigator.serviceWorker.controller'):break
  a.wait_for_timeout(50)
 assert a.evaluate('!!navigator.serviceWorker.controller')
 a.set_viewport_size(dict(width=390,height=844))
 member_open(a,base+'?go=study')
 expect(a.locator('#studyShelf .title71')).to_have_count(12)
 expect(a.locator('#studyCount71')).to_contain_text('43 free studies')
 shot(a,'Study')
 a.locator('#studyShelf .title71').first.click()
 move('readerBoard','f1c4')
 expect(a.locator('#readerStatus')).to_contain_text('Correct')
 a.fill('#studyNote','A second attacker on f7')
 member_reload(a)
 a.evaluate("page('study')")
 a.locator('#studyShelf .title71').first.click()
 expect(a.locator('#studyNote')).to_have_value('A second attacker on f7')
 a.click('#nextChapter')
 a.wait_for_timeout(120)
 shot(a,'Chapter')
 a.click('#readerLibrary')
 a.click('#newStudy71')
 a.fill('#studyTitle','My Italian')
 a.fill('#studyPGN','1. e4 e5 2. Nf3 Nc6')
 a.click('#createStudy button')
 move('readerBoard','f1c4')
 expect(a.locator('#readerSide')).to_contain_text('5 / 5')
 with a.expect_download() as d:a.click('#downloadStudy')
 assert 'Bc4' in Path(d.value.path()).read_text()
 a.click('[data-destination=home]')
 a.context.set_offline(True)
 member_open(a,url)
 move('board',answers[key])
 expect(a.locator('#feedback')).to_contain_text('Checkmate')
 a.click('a[href="../?go=rush"]')
 expect(a.locator('#rush')).to_be_visible()
 assert not errors,errors
 print('PASS precise sharing, unrated retries, promotion, study interactions, PGN, notes and offline pages')
