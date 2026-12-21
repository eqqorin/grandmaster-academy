"""Run real challenge and card functions against a disposable local Postgres database."""
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright, expect
import json, os, subprocess
db=subprocess.Popen(['node','tests/adaptive.mjs','--browser'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
assert db.stdout.readline().strip()=='ready'
headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}
errors=[]
snap={}
bank={r[0]:r for r in json.load(open("assets/problems.json"))}
base='http://127.0.0.1:8105/'
def route(r):
    name=r.request.url.split('/')[-1]
    if name=='academy_players':
        return r.fulfill(json=dict(handle='Member',rating=400,games=0,wins=0,losses=0,draws=0,joined='2026-01-01',recent=[],history=[],mates=0),headers=headers)
    if name not in ('academy_challenge','academy_card'):return r.abort()
    args=r.request.post_data_json
    db.stdin.write(json.dumps([name,args])+'\n');db.stdin.flush()
    data=json.loads(db.stdout.readline())
    if 'failure' in data:errors.append(data['failure'])
    snap[name]=data
    r.fulfill(json=data,headers=headers)
def shot(name):
    if os.getenv('SHOTS'):a.screenshot(path='/tmp/'+name+'.png')
def size(w):
    a.set_viewport_size(dict(width=w,height=900))
    assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
try:
 with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    a=b.new_page(viewport=dict(width=390,height=844),service_workers='block')
    a.add_init_script('window.useChallengeDB=true')
    a.route('https://*.supabase.co/**',route)
    a.on('pageerror',lambda e:errors.append(str(e)))
    a.set_default_timeout(6000)
    member_open(a,base)
    expect(a.locator('#dailySide78')).to_contain_text('Challenge Elo 400')
    start=snap['academy_challenge']
    a.click('#daily78 a')
    expect(a.locator('#board button')).to_have_count(64)
    assert snap['academy_challenge']==start
    shot('board82')
    for w in [320,390,720,1024,1366,390]:size(w)
    for i,move in enumerate(bank[start['id']][2][::2]):
        for s in [move[:2],move[2:4]]:a.click('#board [data-square="'+s+'"]')
        if len(move)==5:a.click('#promotion button[aria-label="'+dict(q='queen',b='bishop',r='rook',n='knight')[move[4]]+'"]')
        expect(a.locator('#feedback')).not_to_contain_text('Checking')
        assert snap['academy_challenge']['seq']==i+1
    expect(a.locator('#streak')).to_contain_text("1-day streak · 1 solved")
    earned=snap['academy_challenge']['rating']
    assert earned>400
    member_reload(a)
    expect(a.locator('#next')).to_be_visible()
    assert snap['academy_challenge']['rating']==earned
    a.click('#next')
    expect(a.locator('h1')).to_have_text('Challenge 2')
    assert snap['academy_challenge']['id']!=start['id']
    expect(a.locator('#hint,#answer')).to_have_count(0)
    assert snap['academy_challenge']['rating']==earned
    for move in bank[snap['academy_challenge']['id']][2][::2]:
        for s in [move[:2],move[2:4]]:a.click('#board [data-square="'+s+'"]')
        if len(move)==5:a.click('#promotion button[aria-label="'+dict(q='queen',b='bishop',r='rook',n='knight')[move[4]]+'"]')
        expect(a.locator('#feedback')).not_to_contain_text('Checking')
    assert snap['academy_challenge']['rating']>earned
    a.click('#retry');expect(a.locator('#streak')).to_contain_text('Practice')
    expect(a.locator('#hint,#answer')).to_have_count(0)
    print("PASS home preview, server-backed solves, reload, Elo, unassisted puzzle and retry")
    member_open(a,base+'?account=1')
    a.click('#custom82 summary')
    expect(a.locator('#edit82')).to_be_visible()
    expect(a.locator('#myTitle86')).to_have_text('♛ Founding Member')
    assert a.locator('#badge82 option[value="grandmaster"]').evaluate("el=>el.disabled")
    a.select_option('#font82','mono')
    a.select_option('#badge82','scout')
    a.fill('#bio82','Italian Game <b>club</b> ♟')
    a.set_input_files('#file82','assets/192.png')
    expect(a.locator('#crop82')).to_be_visible()
    a.locator('#zoom82').press('ArrowRight')
    a.locator('#pan82').press('ArrowRight')
    for w in [320,390,720,1024,1366,390]:size(w)
    a.evaluate('custom82.scrollIntoView()')
    shot('card82')
    a.click('#save82')
    expect(a.locator('#notice82')).to_have_text('Profile saved.')
    assert snap['academy_card']['photo'] and len(snap['academy_card']['photo'])<=32768
    member_reload(a)
    a.click('#custom82 summary')
    expect(a.locator('#bio82')).to_have_value('Italian Game <b>club</b> ♟')
    expect(a.locator('#font82')).to_have_value("mono")
    assert a.evaluate("document.querySelector('#portrait82 img').naturalWidth")==160
    a.evaluate("openAcademyPlayer('Member')")
    expect(a.locator('#players .title82')).to_have_text("Puzzle Scout")
    expect(a.locator('#players .early86')).to_have_text("♛ Founding Member")
    assert a.locator('#players .bio82 b').count()==0
    expect(a.locator('#players .bio82')).to_have_text('Italian Game <b>club</b> ♟')
    assert "monospace" in a.locator(".playerSummary h2").evaluate("el=>getComputedStyle(el).fontFamily")
    assert not a.locator("#saveHandle,#nameOptions78").count()
    shot('public82')
    a.click('.cardActions82 button')
    a.click('#remove82')
    a.click('#save82')
    expect(a.locator('#notice82')).to_have_text('Profile saved.')
    assert snap['academy_card']['photo']==''
    print("PASS photo crop, upload, removal, unlocks, persistence and public profile escaping")
    for w in [390,1280]:
        size(w)
        a.click('[data-destination=more]' if w==390 else '[data-icon=search]')
        a.click('[data-group=Openings] summary')
        assert a.locator('[data-group=Openings] button:visible').all_text_contents()==['Openings','Training board']
        a.click('[data-group=Openings] [data-page=library]')
        expect(a.locator('#library')).to_be_visible()
        if not a.evaluate('openingTools82.open'):a.click('#openingTools82 summary')
        for name in ['catalog','explorer','book']:
            a.click('#openingTools82 [data-go='+name+']')
            expect(a.locator('#'+name)).to_be_visible()
            a.evaluate("page('library')")
    assert not errors,errors
    print("PASS compact mobile and desktop menu with all secondary destinations")
    b.close()
finally:
 db.stdin.close();db.wait(timeout=10)
