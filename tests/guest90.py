"""Exercise signed-out training and local saves, then switch identities."""
import os,json
from playwright.sync_api import sync_playwright,expect
from member_fixture import member_open
base='http://127.0.0.1:8105/'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=['--no-sandbox'])
 a=b.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True,service_workers='block',reduced_motion='reduce')
 a.set_default_timeout(12000)
 failures=[];calls=[]
 a.on("pageerror",lambda e:failures.append(str(e)))
 def api(route):
    name=route.request.url.split('?')[0].split('/')[-1]
    if route.request.method!='OPTIONS':calls.append(name)
    data={'settings':{'external':{'google':True}},'academy_watch':{'games':[],'count':0},'rush_board':{'rows':[]}}.get(name,{})
    if name=='academy_guess_elo':
        assert route.request.method=='OPTIONS' or (route.request.post_data_json=={} and route.request.headers.get('authorization')=='Bearer test')
        data=dict(day='2026-12-21',kind='Blitz',clock='300+0',line='f3 e5 g4 Qh4#',result='0-1',secondsLeft=300,stats=dict(played=0,best=None,streak=0))
    route.fulfill(json=data,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'})
 a.route('https://*.supabase.co/**',api)
 a.goto(base+'?join=1')
 expect(a.locator('#landing86')).to_be_visible()
 expect(a.locator('#access90 #registerPlayer')).to_be_visible()
 a.fill('#email','sample@example.invalid')
 a.fill('#playerPassword','unsubmitted-password')
 a.click('#switchAuth')
 expect(a.locator('#playerPassword')).to_have_value('')
 expect(a.locator('#passwordLogin')).to_be_visible()
 a.keyboard.press('Escape')
 expect(a.locator('#access90')).to_be_hidden()
 expect(a).to_have_url(base)
 a.click('#login86')
 expect(a.locator('#email')).to_have_value('')
 a.click('#dismissAccount90')
 a.click('#explore90')
 expect(a.locator('#home .guestNote90')).to_be_visible()
 for selector in ['#start78','#friend78']:
    a.click(selector)
    expect(a.locator('#access90 #passwordLogin')).to_be_visible()
    expect(a.locator('#online')).to_be_hidden()
    a.click('#dismissAccount90')
    expect(a.locator('#home')).to_be_visible()
 print("PASS inline signup, switch, clear secrets, explore, online and challenge gates")
 def visit(name):
    a.evaluate("name=>page(name)",name)
    expect(a.locator('#'+name)).to_be_visible()
    expect(a.locator('#access90')).to_be_hidden()
 for name in ['coach','paths','study','library','arena','tactics','watch','rush']:
    visit(name)
    if name=='tactics':
        expect(a.locator('#thint')).to_have_count(0)
        for square in ['e1','e8']:a.click('#tboard [data-square='+square+']')
        expect(a.locator('#tfeedback')).to_contain_text('Correct!')
        a.reload()
        expect(a.locator('#tstats')).to_contain_text('1/6 clean solves')
    if name=='arena':expect(a.locator('#aboard [data-square]')).to_have_count(64)
 a.click('#rushStart')
 expect(a.locator('#rushBoard [data-square]')).to_have_count(64)
 a.click('#rushStart')
 a.click('#rushKind label:has-text("Ranked")')
 a.click('#rushStart')
 expect(a.locator('#access90')).to_be_visible()
 a.click('#dismissAccount90')
 visit('guessElo')
 expect(a.locator('#guessStage88')).to_be_visible()
 expect(a.locator('#guessElo .guestNote90')).to_be_visible()
 for field in a.locator('#estimates88 input[type=number]').all():field.fill("1200")
 a.click('#lock88')
 expect(a.locator('#score88')).to_be_visible()
 score=a.inner_text('#score88')
 a.reload()
 expect(a.locator('#score88')).to_have_text(score)
 expect(a.locator('#played88')).to_have_text('1')
 print("PASS training pages, practice run, ranked gate and local Guess the Elo result after reload")
 a.goto(base+'puzzle/?id=0000H')
 for sq in ['d5','g2']:a.click('#board [data-square='+sq+']')
 expect(a.locator('#streak')).to_have_text('Guest practice · 1 solved')
 a.reload()
 expect(a.locator('#feedback')).to_contain_text('Checkmate')
 a.click('#retry')
 for sq in ['d5','g2']:a.click('#board [data-square='+sq+']')
 expect(a.locator('#streak')).to_have_text('Guest practice · 1 solved')
 a.goto(base+'puzzle/')
 expect(a.locator('#board button')).to_have_count(64)
 expect(a.locator('#hint,#answer')).to_have_count(0)
 saved=a.evaluate("""()=>{
    const key="gm-profile-v81:guest:puzzles90";
    const h=JSON.parse(localStorage.getItem(key));h.current.hint=true;
    localStorage.setItem(key,JSON.stringify(h));return h.current.id;
 }""")
 a.reload()
 expect(a.locator('#board button')).to_have_count(64)
 expect(a.locator('#board .chosen')).to_have_count(0)
 expect(a.locator('#feedback')).to_contain_text('Find the best move')
 with open('assets/problems.json') as source:
    line=next(r[2] for r in json.load(source) if r[0]==saved)
 for move in line[::2]:
    for s in [move[:2],move[2:4]]:a.click('#board [data-square="'+s+'"]')
    if len(move)>4:a.click('#promotion button[aria-label="'+dict(q='queen',b='bishop',r='rook',n='knight')[move[4]]+'"]')
 expect(a.locator('#next')).to_be_visible()
 a.reload()
 expect(a.locator('#next')).to_be_visible()
 a.click('#next')
 expect(a.locator('#finish')).to_be_hidden()
 a.reload()
 expect(a.locator('#board button')).to_have_count(64)
 expect(a.locator('#hint,#answer')).to_have_count(0)
 assert a.evaluate('JSON.parse(localStorage.getItem("gm-profile-v81:guest:puzzles90")).turn===1')
 assert set(calls)<={'settings','academy_watch','rush_board','academy_flags'},calls
 assert not failures,failures
 print("PASS guest mate, retry, no duplicate, ignored legacy hint and next puzzle saved without score requests")
 a.goto(base+'?go=home')
 expect(a.locator('#home')).to_be_visible()
 # Keep the unrelated signed-in rewards lookup in memory like member_fixture.
 a.add_init_script("""(()=>{
   const original=window.fetch;
   window.fetch=(url,opts)=>String(url).endsWith('/functions/v1/academy-kingdom')?
    Promise.resolve(Response.json({})):original(url,opts);
 })()""")
 member_open(a,base+'?go=tactics')
 expect(a.locator('#tactics')).to_be_visible()
 assert a.evaluate('academyLocalProfile!=="guest" && !localStorage.getItem("gm-tactics-v3")')
 expect(a.locator('#tstats')).to_contain_text('0/6 clean solves')
 assert a.evaluate('JSON.parse(localStorage.getItem("gm-profile-v81:guest:gm-tactics-v3"))[0].clean')
 expect(a.locator('#home .guestNote90')).to_be_hidden()
 visit('guessElo')
 expect(a.locator('#estimates88')).to_be_visible()
 expect(a.locator('#record88')).to_be_hidden()
 assert calls.count('academy_guess_elo')==1
 member_open(a,base+'puzzle/')
 expect(a.locator('#rating82')).to_be_visible()
 expect(a.locator('#side')).to_have_text("Black to move")
 assert not failures,failures
 print("PASS separate local guest and member puzzle storage on the same browser")
 b.close()
