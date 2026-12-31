"""Browser release test with two isolated stores, a revisioned Auth fixture and real Stockfish."""
from playwright.sync_api import sync_playwright,expect
import os,json,time
url=os.getenv("LOCAL_ORIGIN","http://127.0.0.1:8105/")
uid='00000000-0000-0000-0000-000000000001'
member=dict(id=uid,email_confirmed_at='yes',email='fixture@example.invalid')
cloud=None
errors=[];sent=[];state='idle'
def route(r):
    global cloud,state
    name=r.request.url.split('?')[0].split('/')[-1]
    body=r.request.post_data_json or {} if r.request.post_data else {}
    def send(data,status=200):
        return r.fulfill(json=data,status=status,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'})
    if r.request.method=='OPTIONS':return send({})
    if name=='settings':return send({'external':{'google':True}})
    if name=='user':return send(member)
    if name=='academy_membership':return send(dict(verified=True,handle='TestMember'))
    if name=='academy_progress':return send([cloud] if cloud else [])
    if name=='save_academy_v81':
        expected=cloud['revision'] if cloud else 0
        if expected!=body['expected']:return send({},409)
        cloud=dict(revision=expected+1,payload=body['snapshot'])
        return send(cloud['revision'])
    if name=='academy_match85':
        if body['task']=='desk':
            return send(dict(allow=False,available=['TestFriend'],waits=[dict(seconds=600,inc=0,rated=False,median=14,samples=6)]))
        if body['task']=='challenge':
            sent.append(body['recipient']);return send(dict(id='private85'))
        return send({})
    if name=='academy-public':
        if body.get('op')=='lobby':return send(dict(name='TestMember',rating=820,history=[],stats=dict(wins=0,draws=0,games=0),leaders=[]))
        if body.get('task')=='activity':return send(dict(named=True,people=[],queues=[dict(seconds=180,inc=0,rated=False,n=1,ttl=70)],scope='hidden'))
        if body.get('task')=='friends':return send(dict(reserved='TestFriend',items=[]))
        if body.get('op')=='read':
            return send(dict(id='private85',side='w',kind='friend',waiting=state=='idle',rated=False,
                             seconds=600,inc=0,white_ms=24000,black_ms=600000,moves=[],version=1 if state=='idle' else 2,white='TestMember',black='TestFriend'))
    return send({})
def poll(a,p,timeout=14):
    start=time.monotonic()
    while not p():
        if time.monotonic()-start>timeout:raise AssertionError([a.locator('#cloudInfo').text_content(),errors])
        a.wait_for_timeout(80)
def shot(a,name):
    if os.getenv("SHOTS"):a.screenshot(path="/tmp/ux85-"+name+".png")
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=["--no-sandbox"])
    def device(w=390):
        a=b.new_page(viewport=dict(width=w,height=850),service_workers='block')
        a.set_default_timeout(11000)
        a.route("https://*.supabase.co/**",route)
        a.on("pageerror",lambda e:(print(e.stack),errors.append(str(e))))
        a.add_init_script("""window.WebSocket=class {readyState=1; close(){}};
          const original=setInterval;
          window.setInterval=(fn,ms,...args)=>{if(ms===15000&&fn.name==='autoSave')window.saveNow=fn;return original(fn,ms,...args)};
          sessionStorage.setItem('gm-auth-tab-v1',JSON.stringify({access_token:'local',refresh_token:'local',user:"""+json.dumps(member)+"""}));
          window.prefix='gm84:"""+uid+""":';""")
        a.goto(url)
        a.wait_for_selector("body:not(.locked81) #home")
        return a
    a=device(1366)
    a.evaluate("page('settings')")
    a.select_option("#motion85","180")
    a.evaluate("page('arena')")
    def move(board,uci):
        for s in [uci[:2],uci[2:]]:a.click('#'+board+' [data-square="'+s+'"]')
    for u in ['e2e4','d7d5','e4d5']:move('aboard',u)
    expect(a.locator('#practiceBottom85')).to_contain_text('+1')
    a.click('#areset')
    a.evaluate("""academyReview('1. f3 e5 2. g4 Qh4# 0-1','w')""")
    expect(a.locator("#reviewStatus")).to_contain_text("Review complete",timeout=40000)
    expect(a.locator('#turn85')).to_contain_text('Turning point')
    a.locator('#turn85 button').first.click()
    expect(a.locator('#threat85')).to_be_attached()
    expect(a.locator('#consequence85')).to_contain_text('Qh4#')
    shot(a,'turn')
    a.click('#meter70')
    expect(a.locator('#reviewPosition')).to_contain_text('Before')
    a.locator('#meter70').press('Enter')
    a.click('#consequence85 button:text-is("See reply")')
    expect(a.locator('#reviewPosition')).to_contain_text('Qh4#')
    a.click('#played70')
    a.click('#turn85 button:text-is("Comeback Challenge")')
    expect(a.locator('#duel85')).to_be_visible()
    expect(a.locator('#aboard [data-square=f3]')).to_have_attribute('data-own','')
    expect(a.locator('#aboard [data-square=g2]')).to_have_attribute('data-own','')
    expect(a.locator('#aundo')).to_be_disabled()
    move('aboard','g2g4')
    expect(a.locator('#mateResult')).to_be_visible(timeout=20000)
    expect(a.locator('#mateResult')).to_contain_text('Comeback Challenge')
    a.click('#mateResult button:text-is("View board")')
    # Legal, curated final positions for an unambiguous mate and draw.
    for fen,mov in [('7k/8/5KQ1/8/8/8/8/8 w - - 0 1','g6g7'),('7k/8/5KQ1/8/8/8/8/8 w - - 0 1','g6f7')]:
        a.evaluate("fen=>window.arena85(fen,'w',{theme:'Endgame technique'})",fen)
        move('aboard',mov)
        expect(a.locator('#mateResult')).to_contain_text("Position recovered")
        a.click('#mateResult button:text-is("View board")')
    a.evaluate("page('coach')")
    a.click('#reports351 > summary')
    a.click('#recoveries85 summary')
    expect(a.locator('#record85')).to_contain_text('Recovered 2 of 3 attempts')
    a.click('#progress85 summary')
    expect(a.locator('#comparison85')).to_contain_text("—")
    expect(a.locator('#coachTurn85')).to_contain_text('mate in one')
    print("PASS material, interactive meter, reply arrow, actual forced mate by Stockfish, mate and stalemate recovery",flush=True)
    a.evaluate("page('paths')")
    a.click('[data-tier=Beginner]')
    a.locator('.topics83 summary:has-text("Checkmate with rooks")').click()
    a.click('[data-unit="18"]')
    move("studyBoard","b1b6")
    assert a.evaluate("JSON.parse(localStorage.getItem(prefix+'bookmark')).ply===2")
    a.evaluate("saveNow()")
    poll(a,lambda: cloud and cloud['payload'].get('training85',{}).get('bookmark',{}).get('ply')==2)
    assert 'cache' in cloud['payload']['training85']
    phone=device()
    phone.evaluate("page('coach')")
    shot(phone,'coach')
    expect(phone.locator("#resume85")).to_contain_text('Move 2')
    phone.click('#resume85')
    expect(phone.locator('#scoreSheet')).to_contain_text('Rb6+')
    phone.evaluate("page('settings')")
    expect(phone.locator('#motion85')).to_have_value('180')
    phone.evaluate("page('journal84')")
    phone.click('#saved85 summary')
    phone.locator('#saved85 button').first.click()
    expect(phone.locator('#reviewStatus')).to_contain_text("Cached")
    phone.evaluate("""academyReview('1. e4 d5 2. Qh5 dxe4 3. Qd5 Qxd5 0-1','w')""")
    expect(phone.locator("#reviewStatus")).to_contain_text("Review complete",timeout=40000)
    phone.evaluate("page('coach')")
    expect(phone.locator('#coachTurn85')).to_contain_text("queen was taken")
    shot(phone,"queen")
    phone.click('#coachTurn85 button:text-is("Practice weakness")')
    expect(phone.locator('#battleBanner')).to_contain_text("Piece safety")
    phone.evaluate("page('coach')")
    # Calendar boundaries and missing samples, confined to this disposable profile.
    phone.evaluate("""()=>{
      const now=Math.floor(Date.now()/86400000),rows=JSON.parse(localStorage.getItem(prefix+"memory85"));
      const prev=structuredClone(rows[0]);prev.day=now-7;prev.source="previous-week";
      prev.endgame={n:5,score:80};rows[0].endgame={n:5,score:60};
      localStorage.setItem(prefix+"memory85",JSON.stringify([...rows,prev]));
      page("coach");
    }""")
    phone.click("#reports351 > summary")
    phone.click("#progress85 summary")
    expect(phone.locator("#comparison85")).to_contain_text("fell 20 percentage points")
    phone.click('#comparison85 button')
    expect(phone.locator("#lab")).to_be_visible()
    print("PASS played queen loss and calendar comparison with endgame recommendation")
    phone.evaluate("page('coach')")
    phone.click('#recoveries85 summary')
    expect(phone.locator('#record85')).to_contain_text('Recovered 2 of 3 attempts')
    for name in ['coach','gameReview','journal84','settings','arena','online']:
        phone.evaluate('v=>page(v)',name)
        for width in [320,390,768,1366]:
            phone.set_viewport_size(dict(width=width,height=844))
            assert phone.evaluate("document.documentElement.scrollWidth<=innerWidth"),(name,width)
    print("PASS two separate browser profiles, automatic restore of lesson ply, coaching, saved analysis, preferences and records",flush=True)
    expect(phone.locator('#wait85')).to_contain_text('14s')
    phone.click("#searches85 summary")
    expect(phone.locator("#queue85")).to_contain_text("3 min")
    phone.click('#people85 button')
    expect(phone.locator('#gameStatus')).to_contain_text('TestFriend')
    assert sent==['TestFriend']
    phone.evaluate("found85.checked=true")
    state='paired'
    phone.evaluate("reconnect.click()")
    expect(phone.locator('#myTime')).to_have_class('running warning85',timeout=10000)
    expect(phone.locator('#netState')).to_contain_text("Opponent found")
    shot(phone,'match')
    assert not errors,errors
    print("PASS open queues, sample-backed estimates, direct challenge, low-clock warning and responsive layouts")
    b.close()
