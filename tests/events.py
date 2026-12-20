"""Three private contexts, actual client and chess rules, ephemeral database. No production traffic."""
import json,os,subprocess,re
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
db=subprocess.Popen(['node','tests/events.mjs','--browser'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
assert db.stdout.readline().strip()=='ready'
def call(who,payload):
 db.stdin.write(json.dumps({**payload,'who':who})+'\n');db.stdin.flush()
 return json.loads(db.stdout.readline())
def route(who):
 def handle(r):
    if not r.request.url.split('?')[0].endswith('academy-public'):return r.abort()
    data=r.request.post_data_json
    if data['op']=='exhibition' or (data['op']=='events' and data.get('task') in ('season','boss')):
        errors.append('retired event request')
        return r.abort()
    if data['op']!='events':return r.abort()
    reply=call(who,data)
    r.fulfill(json=reply,status=400 if 'error' in reply else 200,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'})
 return handle
base="http://127.0.0.1:8105/"
errors=[]
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    def seat(n):
        a=b.new_page(viewport=dict(width=390,height=844),service_workers='block')
        a.route("https://*.supabase.co/**",route(n))
        a.on('pageerror',lambda e:errors.append(str(e)))
        a.on('dialog',lambda d:d.accept())
        a.set_default_timeout(9000)
        a.add_init_script("Object.defineProperty(navigator,'share',{value:async data=>{window.shared=data}})")
        if n!=4:a.add_init_script("""sessionStorage.setItem("gm-auth-tab-v1",JSON.stringify({access_token:"fixture",refresh_token:"fixture",user:{id:"00000000-0000-0000-0000-000000000001"}}))""")
        member_open(a,base);return a
    def visit(a,k):a.evaluate('k=>page(k)',k)
    def move(a,board,m):
        for sq in [m[:2],m[2:4]]:a.click('#'+board+'Board [data-square="'+sq+'"]')
    def widths(a):
        for w in [320,390,440,768,1280,390]:
            a.set_viewport_size(dict(width=w,height=844))
            assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,a.locator('main>section:not(.hidden)').first.get_attribute('id'))
    def shot(a,name):
        if os.getenv('SHOTS'):
            a.evaluate('window.scrollTo(0,0)');a.wait_for_timeout(150);a.screenshot(path='/tmp/GMA-'+name+'.png')
    owner=seat(0);one=seat(1);guest=seat(4)
    for url in ['?go=showmatch','?go=championship','?go=teamBoss','?exhibition=12345678-1234-1234-1234-123456789012']:
        member_open(guest,base+url)
        expect(guest.locator('#home')).to_be_visible()
        assert not guest.locator('#showmatch,#teamBoss,#championship,#banner68,[data-go="showmatch"]').count()
    print("PASS retired event links fall back to Home without event requests")
    visit(one,'creator');one.click('#creator summary:text-is("Create a free lesson")')
    one.fill('[aria-label="Lesson title"]','The Italian Game')
    one.fill('[aria-label="PGN main line"]','1. e4 e5 2. Nf3 Nc6 3. Bc4')
    one.fill('[aria-label="Question for the student"]','Which bishop can pressure f7?')
    one.select_option('[aria-label="First student move"]','4')
    one.fill('[aria-label="Explanation after solving"]','The bishop attacks f7 from c4.')
    one.click('button:text-is("Submit for approval")')
    expect(one.locator('#creator')).to_contain_text("pending")
    visit(guest,'creator');expect(guest.locator('#creator')).not_to_contain_text("Italian")
    visit(owner,'creator');owner.click('button:text-is("Review queue")')
    owner.click('button:text-is("Inspect lesson")');owner.click('button:text-is("Approve and publish")')
    expect(owner.locator('#creator')).to_contain_text('No submissions')
    visit(guest,'study')
    expect(guest.locator("#studyShelf")).to_contain_text("The Italian Game")
    guest.click("#compact71")
    expect(guest.locator('#studyShelf')).to_contain_text('Which bishop can pressure f7?')
    guest.click('[data-shelf="topics"]')
    guest.click('.topic71:has-text("Community")')
    expect(guest.locator('#studyShelf .title71')).to_have_text('The Italian Game')
    guest.evaluate("reviewPGN.value='1. e4 e5 *'")
    guest.click('#studyShelf .title71')
    expect(guest.locator('#creator')).to_contain_text("Which bishop can pressure f7?")
    move(guest,'creator','f1c4')
    expect(guest.locator('#creator')).to_contain_text('The bishop attacks f7')
    expect(guest.locator('#reviewPGN')).to_have_value('1. e4 e5 *')
    guest.click('#creator button:text-is("Back to lessons")')
    guest.click('#creator button:text-is("Play lesson")')
    expect(guest.locator('#creator')).to_contain_text('Which bishop can pressure f7?')
    widths(guest)
    print('PASS submit, conceal, moderate, publish and solve a community lesson',flush=True)
    visit(one,'gameReview')
    one.fill('#reviewPGN','1. f3 e5 2. g4 Qh4#');one.select_option('#depth','8');one.click('#reviewStart')
    expect(one.locator('#reviewStatus')).to_contain_text('Review complete',timeout=25000)
    one.click('#reviewActions68 button:text-is("Add to Chess DNA")')
    one.click('#reviewActions68 button:text-is("Rescue My Game")')
    one.click('button:text-is("Share rescue")')
    url=one.evaluate('shared.url');assert url.startswith(base+'#rescue=') and not 'user' in url
    member_open(guest,url);member_reload(guest)
    expect(guest.locator('#rescueGame')).to_contain_text('Survive six moves')
    move(guest,'rescueGame','e2e4')
    expect(guest.locator('#rescueGame')).to_contain_text('Stockfish ·')
    visit(one,'ghost')
    one.click('#ghost button:text-is("See Chess DNA")')
    expect(one.locator('#chessDNA')).to_contain_text('2 moves')
    one.click('button:text-is("Face my ghost")');one.click('button:text-is("Play my ghost")')
    expect(one.locator('#ghost .line68')).to_contain_text('f3')
    move(one,'ghost','e7e5');expect(one.locator('#ghost .line68')).to_contain_text('g4')
    move(one,'ghost','d8h4');expect(one.locator('#ghost')).to_contain_text('You won')
    expect(one.locator('#mateHeading')).to_have_text('You won!')
    expect(one.locator('#ghostBoard .mateCrown')).to_have_count(1)
    one.click('#mateResult button:text-is("View board")')
    assert not one.locator('#adventure,#rivalry').count()
    print('PASS rescue link, local engine, DNA and ghost replay',flush=True)
    for key,phrase in [('road','rated games'),('chessDNA','move'),('ghost','simulation'),('rescueGame','position')]:
        visit(one,key);expect(one.locator('#'+key)).to_contain_text(phrase);widths(one)
    assert not errors,errors
    print('PASS remaining practice screens at mobile and desktop sizes')
finally:db.terminate()
