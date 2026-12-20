"""Exercise the new flows against a local account fixture, PGlite and real Stockfish."""
import json,os,subprocess
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
db=subprocess.Popen(["node","tests/archive84.mjs","--browser"],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
assert db.stdout.readline().strip()=="ready"
def route(r):
    if r.request.url.endswith("rpc/academy_game_log"):
        db.stdin.write(json.dumps(r.request.post_data_json)+"\n")
        db.stdin.flush()
        r.fulfill(content_type="application/json",body=db.stdout.readline())
    else:r.abort()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=["--no-sandbox"])
    a=b.new_page(viewport=dict(width=390,height=844),service_workers="block")
    a.route("https://*.supabase.co/**",route)
    a.set_default_timeout(12000)
    errors=[]
    a.on("pageerror",lambda e:errors.append(str(e)))
    a.add_init_script("""window.workers=0;window.Worker=class extends Worker{
      constructor(src,...args){super(src,...args);if(String(src).includes('stockfish'))workers++}
    };window.key84="gm84:00000000-0000-0000-0000-000000000001:";""")
    member_open(a,"http://127.0.0.1:8105/")
    assert a.evaluate(r"""!performance.getEntriesByType('resource').some(x=>/\/(scan|desk|rush|journal84|scout84|stockfish)\.js/.test(x.name))""")
    def shot(name):
        if os.getenv("SHOTS"):a.screenshot(path="/tmp/new-"+name+".png")
    def fit():
        for w in [320,390,768,1366,390]:
            a.set_viewport_size(dict(width=w,height=844))
            assert a.evaluate("document.documentElement.scrollWidth<=innerWidth"),w
    def visit(view):a.evaluate("x=>page(x)",view)
    a.evaluate("localStorage.setItem(key84+'intro','true');dispatchEvent(new CustomEvent('home84',{detail:{rating:400}}))")
    a.select_option("#want84","4")
    opening=a.locator("#introLesson84").text_content().split(" · ")[-1]
    assert opening and "undefined" not in opening
    a.select_option("#want84","2")
    expect(a.locator("#introLesson84")).to_contain_text("Meet a mating threat")
    shot("intro")
    a.click("#take84")
    expect(a.locator("#lab")).to_be_visible()
    visit("home")
    expect(a.locator("#welcome84")).to_be_hidden()
    expect(a.locator("#homeTag84")).to_contain_text("Beginner")
    a.click("#homePrimary84")
    expect(a.locator("#topic")).to_contain_text("Two rooks")
    visit("home")
    a.evaluate("dispatchEvent(new CustomEvent('home84',{detail:{rating:810}}))")
    expect(a.locator("#homeTag84")).to_contain_text("800 Elo reached")
    expect(a.locator("#homeNote84")).to_contain_text("90 to reach 900")
    visit("settings")
    fit()
    a.select_option("#layout84","Advanced")
    a.check("#eco84")
    a.click("#prefs84 details:first-of-type summary")
    a.locator("#keys84 input").first.fill("z")
    a.locator("#keys84 input").first.blur()
    a.check("#assist84")
    a.click("#prefs84 details:last-of-type summary")
    a.select_option("#pv84","2")
    shot("settings")
    member_reload(a)
    expect(a.locator("#homePrimary84")).to_have_text("Opening stats")
    assert a.evaluate("window.academyEco && window.academyConditions")
    print("PASS new player goal, first lesson, adaptive rating, milestone, persistent veteran override")
    visit("arena")
    a.keyboard.press("z")
    expect(a.locator("#exit84")).to_be_visible()
    expect(a.locator("#aboard")).to_be_visible()
    expect(a.locator("#arenaTools")).to_be_hidden()
    shot("focus")
    a.keyboard.press("b")
    expect(a.locator("#aboard .piece-custom").first).to_be_hidden()
    a.keyboard.press("b")
    expect(a.locator("#aboard .piece-custom").first).to_be_visible()
    a.evaluate("window.tile=document.querySelector('#aboard [data-square=e2]')")
    a.click("#aboard [data-square=e2]")
    assert a.evaluate("tile.isConnected && tile.classList.contains('selected')")
    a.click("#aboard [data-square=e4]")
    a.keyboard.press("Escape")
    expect(a.locator("#exit84")).to_be_hidden()
    assert a.evaluate("""async()=>{
      const {Chess}=await import('./assets/chess.mjs'),{premoves}=await import('./premove.js?v=84');
      const holder=document.createElement('div'),board=document.createElement('div');holder.append(board);
      const pre=premoves(board);
      function test(guard,actual){
        const g=new Chess();g.move('e4');pre.waiting(true);
        pre.tap(g,'w','g1',2);pre.tap(g,'w','f3',2);
        holder.querySelector('[aria-label="Play only after"]').value=guard;
        const m=g.move(actual);
        return pre.take(g,'w',2,m)?.lan;
      }
      return test('e7e5','e5')==='g1f3' && !test('e7e5','d5') && !test('','e5') && test('*','d5')==='g1f3';
    }""")
    print("PASS shortcuts, focus, blindfold, retained tile, conditional premove acceptance and cancellation")
    visit("home")
    a.evaluate("""localStorage.setItem('gm-lines',JSON.stringify([{side:'w',name:'Test line',pgn:'1. f3 e5'}]))""")
    a.click("#homePrimary84")
    expect(a.locator("#matches84 button[data-score]")).to_have_count(40)
    a.click("#more84")
    expect(a.locator("#matches84 button[data-score]")).to_have_count(44)
    expect(a.locator("#lines84")).to_contain_text("43 L")
    a.click("#trends84 summary")
    a.select_option("#pool84","Blitz")
    expect(a.locator("#graph84 circle")).to_have_count(1)
    a.select_option("#pool84","Rapid")
    expect(a.locator("#graph84 circle")).to_have_count(40)
    fit()
    shot("archive")
    a.fill("#opponent84","West")
    a.click("#lookup84")
    expect(a.locator("#matches84 button[data-score]")).to_have_count(40)
    a.click("#journal84 details:has(#pace84) summary")
    a.select_option("#result84","W")
    a.click("#lookup84")
    expect(a.locator("#matches84 button[data-score]")).to_have_count(0)
    a.click("#reset84")
    expect(a.locator("#matches84 button[data-score]")).to_have_count(40)
    a.locator("#matches84 button[data-score]").nth(1).click()
    expect(a.locator("#reviewStatus")).to_contain_text("Review complete",timeout=50000)
    expect(a.locator("#both84")).to_contain_text("accuracy")
    expect(a.locator("#missed84 button").first).to_be_attached()
    a.click("#performance84 summary")
    a.locator("#missed84 button").first.click()
    expect(a.locator("#alts84")).to_be_visible()
    a.click("#alts84 summary")
    expect(a.locator("#alts84 p")).to_have_count(2)
    shot("review")
    assert a.evaluate("workers===1")
    member_reload(a)
    a.evaluate("academyReview('1. f3 e5 2. g4 Qh4# 0-1','w')")
    expect(a.locator("#reviewStatus")).to_contain_text("Cached")
    assert a.evaluate("workers===0")
    visit("settings")
    a.select_option("#pv84","1",force=True)
    a.evaluate("academyReview('1. f3 e5 2. g4 Qh4# 0-1','w')")
    expect(a.locator("#reviewStatus")).to_contain_text("Review complete",timeout=50000)
    assert a.evaluate("workers===1")
    print("PASS authenticated archive pagination, search, repertoire, graphs, engine candidates, cache after reload and settings invalidation")
    a.evaluate("""dispatchEvent(new CustomEvent("practiceFinished",{detail:{
      pgn:"1. f3 e5 2. g4 Qh4# 0-1",name:"vs bot",side:"w",stamp:Date.now(),result:"0-1"}}))""")
    for _ in range(120):
        if a.evaluate("JSON.parse(localStorage.getItem(key84+'played'))[0].mated"):break
        a.wait_for_timeout(50)
    else:raise AssertionError("Post-game scan did not finish")
    visit("coach")
    expect(a.locator("#session84 li")).to_have_count(3)
    expect(a.locator("#session84")).to_contain_text("a previous loss")
    a.click("#weekly84 summary")
    expect(a.locator("#report84")).to_contain_text("1 distinct game")
    fit()
    shot("coach")
    a.click("#start84")
    assert a.evaluate("""async()=>{
      const bank=await (await fetch('./assets/problems.json')).json();
      const session=()=>JSON.parse(localStorage.getItem(key84+'session'));
      const {Chess}=await import('./assets/chess.mjs');
      const click=s=>document.querySelector(s).click();
      for(const id of session().ids){
        const [,fen,moves]=bank.find(row=>row[0]===id),g=new Chess(fen);
        for(const [i,u] of moves.entries()){
          const m=g.move(u);if(i%2)continue;
          for(const sq of [m.from,m.to])click('#studyBoard [data-square='+sq+']');
          if(m.promotion)Array.from(document.querySelectorAll('#promote button')).find(b=>b.textContent===m.san).click();
        }
        if(!session().done.includes(id))throw Error(id);
        click('#continue');
      }
      return session().done.length===5 && new Set(session().done).size===5;
    }""")
    expect(a.locator("#retryGames")).to_be_visible()
    best=a.evaluate("""()=>{const fen=JSON.parse(localStorage.getItem(key84+'session')).retry;
    return JSON.parse(localStorage.getItem("gm-drills66:"+academyLocalProfile)).cards.find(c=>c.fen===fen).bestU}""")
    for sq in [best[:2],best[2:4]]:a.click("#board66 [data-square="+sq+"]")
    visit("coach")
    expect(a.locator("#day84")).to_contain_text("Training complete")
    expect(a.locator("#report84")).to_contain_text("100% wins")
    visit("rush")
    a.click("#rushStart")
    expect(a.locator("#rushBoard [data-square]")).to_have_count(64)
    visit("settings")
    a.locator("#prefs84 details:last-of-type summary").click()
    a.click("#clear84")
    assert a.evaluate("!localStorage.getItem(key84+'cache')")
    print("PASS deferred modules, on-demand Rush and clear review cache")
    assert not errors,errors
    print("PASS postgame memory, weekly report, five clean solves, personal position, recovery rate and completion")
    b.close()
db.terminate()
