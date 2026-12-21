"""Check the daily return path, privacy and sharing against a local app on port 8105."""
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
import json,os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 base="http://127.0.0.1:8105/"
 def page(signed=False):
    a=b.new_page(viewport=dict(width=390,height=844))
    a.set_default_timeout(6000)
    a.on('pageerror',lambda e:errors.append(str(e)))
    a.add_init_script("""Object.defineProperty(navigator,'share',{value:async d=>{window.shared=d}})""")
    if signed:a.add_init_script("""sessionStorage.setItem("gm-auth-tab-v1",JSON.stringify({access_token:"fixture",refresh_token:"test",user:{id:"00000000-0000-0000-0000-000000000001"}}))""")
    def backend(r):
        if r.request.url.endswith('academy-public'):
            data=r.request.post_data_json
            if data['op']=='pick':
                polls.append(data)
                return r.fulfill(json={'open':True,'mine':data.get('move'),'total':3,'counts':[dict(move=data.get('move'),votes=3)]} if data.get('move') else {'mine':None,'open':True,'total':None,'counts':[]},headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'})
        r.abort()
    a.route("https://*.supabase.co/**",backend)
    return a
 errors=[];polls=[]
 a=page()
 def read(k='00000000-0000-0000-0000-000000000001'):
    return a.evaluate("k=>JSON.parse(localStorage.getItem('gm-three-v1:'+k))",k)
 def move(tab,m):
    for sq in [m[:2],m[2:4]]:tab.click('#board67 [data-square="'+sq+'"]')
    if len(m)>4:tab.click('#choices67 button[aria-label="Promote to '+dict(q='queen',r='rook',n='knight',b='bishop')[m[4]]+'"]')
 def shot(name):
    if os.getenv('SHOTS'):
        a.evaluate("window.scrollTo(0,0)");a.wait_for_timeout(150)
        a.screenshot(path='/tmp/GMA-'+name+'.png')
 def widths():
    for width in [320,390,440,768,1280,390]:
        a.set_viewport_size(dict(width=width,height=844))
        assert a.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
 member_open(a,base)
 a.evaluate("navigator.serviceWorker.ready.then(()=>true)")
 a.wait_for_function("!!navigator.serviceWorker.controller")
 expect(a.locator('#peek67 span')).to_have_count(64)
 widths();shot("Daily-Three")
 a.select_option('#goal67','endings')
 a.select_option('#goal67','auto')
 a.evaluate("page('gameReview')")
 a.select_option('#depth','8')
 a.fill('#reviewPGN','1. f3 e5 2. g4 Qh4#');a.click('#reviewStart')
 expect(a.locator('#reviewStatus')).to_contain_text('Review complete',timeout=30000)
 a.click('#trainSummary button[data-go=dailyThree]')
 expect(a.locator('#source67')).to_have_text('From your review')
 cards=read()['daily']['cards']
 assert cards[0]['id']=='mine' and cards[0]['old']=='g4' and cards[0]['reply']=='Qh4#'
 assert cards[1]['theme']=='mateIn2'
 assert not polls
 widths()
 move(a,cards[0]['line'][0])
 expect(a.locator('#detail67')).to_contain_text('g4 Qh4#')
 a.click('button:text-is("Replay my move")');expect(a.locator('#side67')).to_contain_text('original')
 a.click('button:text-is("See improvement")')
 shot('Second-Chance')
 a.click('button:text-is("Next position")')
 move(a,cards[1]['line'][0])
 a.wait_for_timeout(470)
 a.click('#exit67');member_reload(a)
 expect(a.locator('#begin67')).to_have_text('Resume')
 a.click('#begin67')
 expect(a.locator('#step67')).to_have_text('2 / 3')
 move(a,cards[1]['line'][2])
 a.click('#actions67 .primary')
 assert not polls
 expect(a.locator('#actions67 button')).to_have_count(0)
 for m in cards[2]['line'][::2]:
    move(a,m);a.wait_for_timeout(480)
 expect(a.locator('#poll67')).to_contain_text('three players')
 assert len(polls)==1 and polls[0]['task']=='results' and 'fen' not in polls[0] and 'move' not in polls[0]
 a.click('#actions67 .primary')
 expect(a.locator('#recap67 h2')).to_contain_text('3 of 3')
 widths();shot('Daily-Recap')
 a.click('#recap67 button:text-is("Challenge a friend")')
 url=a.evaluate('window.shared.url')
 assert url.startswith(base+'?pick=') and len(url.split('=')[1])==10 and 'fen' not in url
 assert len(read()['history'])==1
 a.click('#recap67 .posters67 summary')
 for k in ('puzzle','answer'):
    with a.expect_download() as download:
        a.click('button:text-is("Save '+k+'")')
    raw=download.value.path().read_bytes()
    assert raw[:4]==b'\x89PNG' and int.from_bytes(raw[16:20],'big')==1080 and int.from_bytes(raw[20:24],'big')==1920
    if os.getenv('SHOTS'):download.value.save_as('/tmp/GMA-'+k.capitalize()+'-Card.png')
 a.click('#recap67 .recapLine67:first-of-type');a.click('#actions67 .primary')
 a.click('#actions67 .primary');a.click('#actions67 .primary')
 assert len(read()['history'])==1
 fixed=page()
 member_open(fixed,url)
 expect(fixed.locator('#title67')).to_have_text('Academy pick')
 expect(fixed.locator('#step67')).to_have_text(url.split('=')[1])
 fixed.close()
 other=page(True);member_open(other,base+'?pick=today')
 expect(other.locator('#title67')).to_have_text('Academy pick')
 expect(other.locator('#board67 button')).to_have_count(64)
 move(other,cards[2]['line'][0]);other.wait_for_timeout(480)
 move(other,cards[2]['line'][2])
 other.click('#poll67 button:text-matches("Add my first move")')
 expect(other.locator('#poll67')).to_contain_text('3 votes')
 assert polls[-1]['move']==cards[2]['line'][0] and polls[-1]['puzzle']==cards[2]['id']
 assert all('fen' not in request for request in polls)
 a.context.set_offline(True)
 a.add_init_script("""const real=Date.now.bind(Date);Date.now=()=>real()+86400000;""")
 member_open(a,base+'?go=dailyThree')
 expect(a.locator('#board67 .sq')).to_have_count(64)
 tomorrow=read()['daily']['cards']
 assert tomorrow[0]['fen']==cards[0]['fen'] and tomorrow[0]['priorDay'] is not None
 assert tomorrow[1]['fen']!=cards[1]['fen']
 move(a,tomorrow[0]['line'][0])
 expect(a.locator('#prompt67')).to_have_text("You remembered")
 expect(a.locator('.compare67')).to_contain_text("1 day ago")
 shot('Remembered')
 for puzzle in tomorrow[1:]:
    a.click('#actions67 .primary')
    expect(a.locator('#actions67 button')).to_have_count(0)
    for m in puzzle['line'][::2]:
        move(a,m);a.wait_for_timeout(480)
 a.click('#actions67 .primary');expect(a.locator('#recap67')).to_contain_text('1 of 1 repeat positions')
 assert len(read()['history'])==2
 assert not errors,errors
 print('PASS reviewed game, follow-up, auto reply, resume, sharing, opt-in poll UI, replay isolation, overnight recall and offline play')
