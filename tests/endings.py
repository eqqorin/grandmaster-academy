"""Practice guidance, draw rules and server result delivery. No production traffic."""
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright, expect
import os, re
url = "http://127.0.0.1:8105/"
errors = []
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=["--no-sandbox"])
    a = b.new_page(service_workers="block",viewport=dict(width=390,height=844))
    a.on("pageerror",lambda e:errors.append(str(e)))
    a.set_default_timeout(7000)
    a.route("https://*.supabase.co/**",lambda r:r.abort())
    member_open(a,url)
    a.click("#learnPlay")
    assert a.input_value("#amode")=="basic"
    expect(a.locator("#learnTip")).to_contain_text("center")
    a.click("#learnIdea")
    expect(a.locator("#aboard .coachSquare")).to_have_count(2)
    assert not a.inner_text("#ahistory")
    for width in (320,390,430,768,1366,390):
        a.set_viewport_size(dict(width=width,height=768))
        expect(a.locator(("#arenaTools" if width>800 else "#arena .panel:first-child")+" #learnPanel")).to_be_visible()
        assert a.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if width>800:assert a.locator("#learnIdea").bounding_box()["y"]<700
    a.click("#learnPanel summary")
    expect(a.locator("#aboard .coachSquare")).to_have_count(0)
    a.click("#learnPanel summary")
    def drag(source,target):
        a.evaluate("window.scrollTo(0,0)")
        expect(a.locator("#aboard [data-square="+source+"] .piece-custom")).to_be_visible()
        def center(s):
            rect=a.locator("#aboard [data-square="+s+"]").bounding_box()
            return (rect['x']+rect['width']/2,rect['y']+rect['height']/2)
        a.wait_for_timeout(80)
        a.mouse.move(*center(source));a.mouse.down()
        a.mouse.move(*center(target),steps=3)
        expect(a.locator('#aboard [data-lifted]')).to_have_count(1)
        a.mouse.up()
    drag("e2","e5")
    assert not a.inner_text('#ahistory')
    drag("e2","e4")
    expect(a.locator("#ahistory")).to_have_text(re.compile(r"1[.] e4 .+"))
    expect(a.locator("#learnIdea")).to_have_text("Show idea")
    line=a.inner_text('#ahistory')
    a.click('[data-destination=home]')
    a.click('#learnPlay')
    assert a.inner_text('#ahistory')==line
    a.click("#aundo")
    assert not a.inner_text('#ahistory')
    a.click("#arenaImport summary")
    def load(pgn):
        a.fill("#pgnbox",pgn)
        a.click("#pgnin")
    load("1. f3 e5 2. g4")
    expect(a.locator("#learnTip")).to_contain_text("checkmate in one")
    a.click("#learnIdea")
    expect(a.locator("#learnTip")).to_contain_text("Qh4#")
    for sq in ("d8","h4"):
        expect(a.locator("#aboard .coachSquare[data-square="+sq+"]")).to_have_count(1)
    a.click("#aflip")
    expect(a.locator("#aboard .coachSquare")).to_have_count(2)
    drag("d8","h4")
    expect(a.locator("#mateHeading")).to_have_text("Black wins")
    a.keyboard.press("Escape")
    a.click("#aflip")
    expect(a.locator("#mateResult")).to_have_count(0)
    expect(a.locator("#aboard .mateCrown")).to_have_count(1)
    a.click("#aundo")
    expect(a.locator("#aboard .mateCrown")).to_have_count(0)
    expect(a.locator("#learnPanel")).to_be_visible()
    print("PASS optional coach, real bot response, resume, checkmate idea, flip, Escape and undo")
    for fen,reason in [
        ("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1","Stalemate"),
        ("7k/8/8/8/8/8/8/7K w - - 0 1","Insufficient material"),
        ("7k/8/8/8/8/8/R7/7K w - - 100 51","Fifty-move rule"),
    ]:
        load('[SetUp "1"]\n[FEN "'+fen+'"]\n\n*')
        expect(a.locator("#mateHeading")).to_have_text("Draw")
        expect(a.locator("#mateReason")).to_have_text(reason)
        expect(a.locator("#mateResult")).to_contain_text("No moves to review")
        expect(a.locator(".mateCrown")).to_have_count(0)
        a.click('#mateResult .primary')
        expect(a.locator('#astatus')).to_have_text("White to move")
    load('[SetUp "1"]\n[FEN "7k/P7/8/8/8/8/8/7K w - - 0 1"]\n\n*')
    expect(a.locator("#learnTip")).to_contain_text("last rank")
    a.evaluate("aboard.scrollIntoView({block:'center'})")
    drag('a7','a8')
    a.click('#apromo button:text-is("Knight")')
    expect(a.locator('#mateReason')).to_have_text("Insufficient material")
    a.click('#mateResult .primary')
    load("1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8")
    expect(a.locator("#mateReason")).to_have_text("Threefold repetition")
    a.click('#mateResult .reviewAction')
    assert "1/2-1/2" in a.input_value("#reviewPGN")
    expect(a.locator("#reviewStatus")).to_contain_text("Review complete",timeout=45000)
    print("PASS stalemate, insufficient material, fifty-move rule and repetition with Stockfish review")

    # Deliver a game update through the normal online client and reconnect it.
    a.unroute("https://*.supabase.co/**")
    room=dict(id="ff25b2a0-8708-411d-bcdc-a86bd847ea45",white="One",black="Two",side="b",
              waiting=False,version=4,seconds=300,inc=0,white_ms=300000,black_ms=300000,
              result=None,rated=True,moves=["e2e4","e7e5"])
    def transport(r):
        if "academy-public" not in r.request.url: return r.abort()
        op=r.request.post_data_json.get("op")
        if op=="lobby":reply={"active":room["id"]}
        elif op=="read":reply=room
        else:return r.abort()
        r.fulfill(json=reply,headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*"})
    a.route("https://*.supabase.co/**",transport)
    a.add_init_script("window.WebSocket=class{readyState=1;close(){}}")
    for score,cause,outcome,detail in [
        ("1-0","Resignation","You lost","Resignation"),
        ("0-1","Time","You won!","Time expired"),
        ("1/2-1/2","Agreement","Draw","Draw by agreement"),
        ("1-0","Time","You lost","Time expired"),
    ]:
        room.update(result=None,reason=None,version=4)
        if cause=="Time" and score=="1-0":room["moves"]=[]
        member_open(a,url+"?go=online")
        expect(a.locator("#gameStatus")).to_contain_text("move")
        assert not a.is_visible("#learnPanel")
        a.evaluate("page('arena')")
        expect(a.locator("#online")).to_be_visible()
        room.update(result=score,reason=cause,version=5,delta=0 if score=="1/2-1/2" else 8 if score=="1-0" else -8)
        a.evaluate("reconnect.click()")
        expect(a.locator("#mateHeading")).to_have_text(outcome)
        expect(a.locator("#mateReason")).to_contain_text(detail)
        expect(a.locator("#mateResult")).to_contain_text(str(-room["delta"])+" Academy Elo")
        expect(a.locator("#liveBoard .mateCrown")).to_have_count(0)
        assert a.is_visible("#mateResult .reviewAction")==bool(room['moves'])
        a.click('#mateResult button:text-is("View board")')
        expect(a.locator('#mateResult')).to_have_count(0)
        member_open(a,url+'?go=online')
        expect(a.locator('#gameStatus')).to_contain_text(cause)
        expect(a.locator('#mateResult')).to_have_count(0)
    assert not errors,errors
    print("PASS simulated match updates for resignation, time, draw offer, no moves, score direction and old results")
