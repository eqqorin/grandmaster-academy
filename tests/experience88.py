"""Real challenge SQL and replays. Local fixtures for the live game and opponent API."""
import json, os, subprocess
from playwright.sync_api import sync_playwright, expect
from member_fixture import member_open
url="http://127.0.0.1:8105/"
db=subprocess.Popen(["node","tests/guess88.mjs","--browser"],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
assert db.stdout.readline().strip()=="ready"
errors=[];requests=[];submissions=[];ranks=[]
headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*"}
room=dict(id="ff25b2a0-8708-411d-bcdc-a86bd847ea45",white="PlayerOne",black="PlayerTwo",side="b",waiting=False,version=4,seconds=300,inc=0,white_ms=300000,black_ms=300000,result=None,rated=True,moves=["e2e4","e7e5"])
live=True
def transport(route):
    name=route.request.url.split('?')[0].split('/')[-1]
    args=route.request.post_data_json or {}
    requests.append(name)
    if name=="academy_guess_elo":
        db.stdin.write(json.dumps(args)+"\n")
        db.stdin.flush()
        reply=json.loads(db.stdout.readline())
        if args:submissions.append((args,reply))
        if len(submissions)==1 and args:return route.abort()
    elif name=="rush_board":ranks.append(args);reply=[]
    elif name=="rush_play":
        assert args['kind']=='3:middle'
        reply=dict(id="one",mode="3",phase="middle",remaining=180000,score=0,strikes=0,seq=0,history=[],
          fen="4k3/8/8/8/8/8/8/R3K3 w - - 0 1",rating=650,status="done" if args["action"]=="finish" else "active")
    elif name=="academy_players":
        assert args['exact_name']=='PlayerOne',args
        reply=dict(handle="PlayerOne",region="US",rating=1547,joined="2026-12-20",games=10,wins=6,losses=3,draws=1,mates=4,recent=[dict(outcome=r) for r in "WLDWWWWLLW"])
        if args["game_mode"]=="casual":reply.update(games=0,wins=0,losses=0,draws=0,recent=[])
    elif name=="academy-public":
        if args.get('op')=='lobby':
            reply=dict(name="PlayerTwo",rating=1200,stats=dict(wins=0,draws=0,games=0),history=[dict(stamp="2026-12-19T09:23:00Z",opponent="PlayerOne",opponentCode="US",seconds=300,inc=0,white=False,result="1-0",reason="Resignation",id=room["id"])],leaders=[])
            if live:reply.update(active=room['id'])
        elif args.get('op')=='read':reply=room
        else:return route.abort()
    else:return route.abort()
    route.fulfill(json=reply,headers=headers)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=['--no-sandbox'])
    a=b.new_page(viewport={"width":390,"height":844},service_workers="block",has_touch=True)
    a.set_default_timeout(10000)
    a.route('https://*.supabase.co/**',transport)
    a.on('pageerror',lambda e:errors.append(str(e)))
    a.add_init_script("""window.WebSocket=class{readyState=1;close(){}};
    Object.defineProperty(navigator,'share',{value:async x=>window.shared=x});""")
    def shot(name):
        if os.getenv("SHOTS"):
            a.screenshot(path="/tmp/88-"+name+".png",full_page=True)
    def sizes(name):
        for w in [320,390,768,1280,390]:
            a.set_viewport_size(dict(width=w,height=900))
            a.wait_for_timeout(120)
            if w in [320,390,1280]:shot(name+str(w))
            assert a.evaluate("document.documentElement.scrollWidth<=innerWidth"),(name,w)
    member_open(a,url)
    assert 'academy_guess_elo' not in requests
    a.click('[data-destination=tactics]')
    a.click('#tactics [data-go=guessElo]')
    expect(a.locator('#board88 .sq')).to_have_count(64)
    expect(a.locator('#board88 .piece-custom')).to_have_count(32)
    expect(a.locator('#reveal88')).to_be_hidden()
    expect(a.locator('#info88')).to_be_visible()
    expect(a.locator('#record88')).to_be_hidden()
    expect(a.locator('#estimateWhite')).to_have_value('')
    expect(a.locator('#estimateBlack')).to_have_value('')
    expect(a.locator('.number89 span')).to_have_text(['',''])
    expect(a.locator('.number89 span').first).to_be_hidden()
    expect(a.locator('#board88 .coord').first).to_have_attribute("data-rank","8")
    a.click('#next88');expect(a.locator('#prev88')).to_be_enabled()
    a.click('#flip88');expect(a.locator('#board88 .coord').first).to_have_text("h1")
    expect(a.locator('#board88 .coord').first).to_have_attribute('data-rank','1')
    expect(a.locator('#board88 .coord').last).to_have_attribute('data-file','a')
    a.click('#first88');a.select_option('#speed88','700');a.click('#play88')
    expect(a.locator('#play88')).to_have_attribute('aria-label','Pause')
    expect(a.locator('#seek88')).to_have_value('2')
    a.click('#play88')
    expect(a.locator('#play88')).to_have_attribute('aria-label','Play')
    a.click('#end88');expect(a.locator('#next88')).to_be_disabled()
    expect(a.locator('#play88')).to_have_attribute('aria-label','Replay')
    a.select_option('#speed88','175')
    a.click('#play88')
    expect(a.locator('#play88')).to_have_attribute('aria-label','Pause')
    a.click('#first88')
    a.locator('#moves88 button').nth(2).click()
    expect(a.locator('#seek88')).to_have_value('3')
    a.keyboard.press('ArrowLeft')
    expect(a.locator('#seek88')).to_have_value('2')
    assert a.locator("#moves88 button").evaluate_all("buttons=>buttons.every(b=>b.scrollWidth<=b.clientWidth+1)")
    sizes("guess")
    a.tap('#help88');expect(a.locator('#rules88')).to_be_visible()
    a.tap('#help88');expect(a.locator('#rules88')).to_be_hidden()
    slider=a.get_by_role('slider', name='White rating slider')
    slider.press('End')
    expect(a.locator('#estimateWhite')).to_have_value('3000')
    expect(a.locator('.number89 span').first).to_have_text('3,000')
    a.fill('#estimateBlack','399');a.click('#lock88')
    assert not submissions
    a.fill('#estimateWhite','1450')
    expect(slider).to_have_value('1450')
    a.evaluate("document.body.dataset.ui='light'")
    sizes("light")
    a.evaluate("document.body.dataset.ui='dark'")
    a.fill('#estimateWhite','1200');a.fill('#estimateBlack','1300');a.click('#lock88')
    expect(a.locator('#problem88')).to_contain_text('Reconnect')
    a.fill('#estimateWhite','1400');a.click('#lock88')
    expect(a.locator('#reveal88')).to_be_visible()
    expect(a.locator('#record88')).to_be_visible()
    expect(a.locator('#info88')).to_be_hidden()
    expect(a.locator('#played88')).to_have_text('1')
    expect(a.locator('#differences88')).to_contain_text('You guessed 1200')
    assert len(submissions)==2 and submissions[0][1]['answer']==submissions[1][1]['answer']
    a.click('#share88')
    text=a.evaluate("window.shared")
    assert text['url']==url+"?go=guessElo" and '1,000' in text['text']
    member_open(a,url+"?go=guessElo")
    expect(a.locator('#reveal88')).to_be_visible()
    expect(a.locator('#estimates88')).to_be_hidden()
    sizes("result")
    print('PASS hidden ratings, playback, flip, reconnect, idempotent scoring, sharing, reload and mobile sizes')
    a.evaluate("page('paths')")
    expect(a.locator('.levels83')).to_be_visible()
    sizes("lessons")
    a.evaluate("page('rush')")
    expect(a.locator('#rushStart')).to_be_enabled()
    a.click('#rushKind label:has-text("Ranked")')
    expect(a.locator('#rushResume')).to_be_visible()
    sizes("rush")
    a.click('#rushMode label:has-text("3 minutes")')
    a.click('#rushPhase label:has-text("Middlegame")')
    assert not ranks
    a.click('#rushRanks88 summary')
    expect(a.locator('#rushLeaders')).to_contain_text('No ranked')
    assert ranks[-1]['kind']=='3:middle'
    a.click('#rushStart');expect(a.locator('#rushBoard button')).to_have_count(64)
    expect(a.locator('#rushSetup88')).to_be_hidden()
    a.click('#rushStart')
    expect(a.locator('#rushStatus')).to_contain_text('Ranked run complete')
    a.click('#rushKind label:has-text("Practice")')
    for value in ['5','survival','3']:
        a.locator('#rushMode label:has(input[value="'+value+'"])').click()
        a.click('#rushStart')
        expect(a.locator('#rushBoard button')).to_have_count(64)
        if value=='5':shot('timed')
        a.click('#rushStart')
        expect(a.locator('#rushSetup88')).to_be_visible()
    print("PASS ranked routing, selected phase and mode, leaderboard and all practice modes")
    member_open(a,url+"?go=online")
    expect(a.locator('#gameStatus')).to_contain_text("move")
    a.tap('#opName')
    expect(a.locator('#opponent88 .donut88')).to_be_visible()
    expect(a.locator('#opponent88 .legend88')).to_contain_text('60.0%')
    expect(a.locator('#opponent88 .form88 b')).to_have_count(10)
    assert a.evaluate('window.inMatch')
    expect(a.locator('#opponent88 .time88')).to_contain_text('Your clock')
    expect(a.locator('#opponent88')).to_contain_text('Completed public matches')
    shot('opponent')
    a.click('#opponent88 [data-mode=rated]')
    expect(a.locator('#opponent88 .donut88')).to_be_visible()
    a.click('#opponent88 [data-mode=casual]')
    expect(a.locator('#opponent88')).to_contain_text('No completed')
    a.keyboard.press('Escape')
    expect(a.locator('#opponent88')).to_be_hidden()
    expect(a.locator('#liveBoard .sq')).to_have_count(64)
    a.click('#opName')
    room.update(result="1-0",reason="Resignation",version=5,delta=8)
    a.evaluate("reconnect.click()")
    expect(a.locator('#mateResult')).to_be_visible()
    expect(a.locator('#opponent88')).to_be_hidden()
    a.click('#mateResult [data-opponent88]')
    expect(a.locator('#opponent88 .donut88')).to_be_visible()
    a.click('#opponent88 .line88 button')
    expect(a.locator('#mateResult')).to_be_visible()
    a.click('#mateResult button:text-is("View board")')
    a.tap('#opName')
    expect(a.locator('#opponent88 .donut88')).to_be_visible()
    a.keyboard.press('Escape')
    live=False
    member_open(a,url+"?go=online")
    a.click('#gamesList [data-opponent88]')
    expect(a.locator('#opponent88 .donut88')).to_be_visible()
    a.keyboard.press('Escape')
    expect(a.locator('#lobby')).to_be_visible()
    shot('lobby')
    assert not errors,errors
    print("PASS live player tap, no navigation, result while open, stats via result and finished game, history, filters and empty record")
    b.close()
finally:
 db.terminate();db.wait()
