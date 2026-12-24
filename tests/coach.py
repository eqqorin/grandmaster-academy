"""Personal advice from completed local engine reviews and piece selection."""
import os
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    a=b.new_page(service_workers='block',viewport=dict(width=390,height=844))
    a.route('https://*.supabase.co/**',lambda r:r.abort())
    a.set_default_timeout(9000)
    errors=[]
    a.on('pageerror',lambda e:errors.append(str(e)))
    member_open(a,'http://127.0.0.1:8105/?go=coach')
    expect(a.locator('#start80')).to_have_text('Solve this puzzle')
    expect(a.locator('#patterns80')).to_be_hidden()
    expect(a.locator('#mentorBoard80 .sq')).to_have_count(64)
    a.locator('#mentorBoard80').press('Enter')
    expect(a.locator('#lab')).to_be_visible()
    a.evaluate("page('home')")
    a.click('#dashboard62 [data-go=coach]')
    a.click('#coach [data-go=importGame]')
    a.fill('#text66','1. f3 e5 2. g4 Qh4#')
    a.select_option('#importSide79','w')
    a.click('#paste66 button[value=review]')
    expect(a.locator('#reviewStatus')).to_contain_text('Review complete',timeout=42000)
    def coach():
        a.click('#trainSummary [data-go=coach]')
        expect(a.locator('#coach')).to_be_visible()
    def side(color):
        a.evaluate("page('gameReview')")
        a.select_option('#trainingSide',color)
        coach()
    coach()
    expect(a.locator('#record80')).to_contain_text('1 game · 2 moves')
    expect(a.locator('#evidence80')).to_contain_text('g4 as White')
    a.click('#clue80 summary')
    expect(a.locator('#clue80 p')).to_contain_text('Qh4#')
    assert 'pattern appeared' not in a.inner_text('#evidence80')
    side('b')
    assert 'g4 as White' not in a.inner_text('#evidence80')
    side('w')
    expect(a.locator('#record80')).to_contain_text('1 game · 2 moves')
    for pgn in ['1. f3 e5 2. g4 Qh4#','1. f4 e5 2. g4 Qh4#']:
        a.evaluate("page('gameReview')")
        if not a.locator("#reviewPGN").is_visible():a.click("#edit70")
        a.fill('#reviewPGN',pgn)
        a.select_option('#depth','8')
        a.click('#reviewStart')
        expect(a.locator('#reviewStatus')).to_contain_text('Review complete',timeout=42000)
        coach()
    expect(a.locator('#record80')).to_contain_text('2 games · 4 moves')
    expect(a.locator('#evidence80')).to_contain_text('2 of your last 2 reviews')
    expect(a.locator('#source80')).to_contain_text('Opening')
    print('PASS cold start, real reviews, side change, import deduplication, recurring theme')
    member_reload(a)
    a.evaluate("page('coach')")
    expect(a.locator('#focus80')).to_have_text('Keep your king safe')
    for width in [320,390,768,1366]:
        a.set_viewport_size(dict(width=width,height=844))
        assert a.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
    a.click('#start80')
    expect(a.locator('#retryGames')).to_be_visible()
    card=a.evaluate("JSON.parse(localStorage.getItem('gm-drills66:00000000-0000-0000-0000-000000000001')).cards.filter(c=>c.theme==='Prevent checkmate').sort((a,b)=>b.loss-a.loss)[0]")
    for square in [card['bestU'][:2],card['bestU'][2:4]]:
        a.click('#board66 [data-square='+square+']')
    expect(a.locator('#compare79')).to_be_visible()
    a.evaluate("page('coach')")
    expect(a.locator('#trend80')).to_contain_text('tomorrow')
    a.click('#extra80')
    expect(a.locator('#lab')).to_be_visible()
    def expect_defense():
        expect(a.locator('#topic')).to_have_text('Prevent Mate')
        expect(a.locator('#idea')).to_contain_text('Stop the immediate mate')
        expect(a.locator('#battleBanner')).to_contain_text('Extra practice · Prevent checkmate')
        assert a.evaluate("""async () => {
          const {drills264}=await import('/drills264.mjs');
          const {Chess}=await import('/assets/chess.mjs');
          const row=drills264.find(r=>document.querySelector('#level').textContent.includes(r[0]));
          if(!row||row[4]!=='preventMate')return false;
          const board=new Chess(row[1]),fields=row[1].split(' ');
          fields[1]=board.turn()==='w'?'b':'w';
          fields[3]='-';
          const mate=g=>g.moves().some(s=>s.endsWith('#'));
          if(!mate(new Chess(fields.join(' '))))return false;
          board.move(row[2][0]);
          return !mate(board)&&!board.isCheckmate();
        }""")
    expect_defense()
    a.evaluate("page('coach')")
    a.locator('#coachTurn85').get_by_role('button',name='Practice weakness').click()
    expect(a.locator('#lab')).to_be_visible()
    expect_defense()
    print('PASS persisted plan, matched retry, spaced recall and targeted tactical exercise')
    a.evaluate("page('settings')")
    expect(a.locator('#pieceChoice')).to_have_value('vector')
    a.select_option('#pieceChoice','heritage')
    member_reload(a)
    expect(a.locator('#pieceChoice')).to_have_value('heritage')
    a.evaluate("page('online')")
    expect(a.locator('#preview79 .piece-custom svg')).to_have_count(32)
    assert a.evaluate("[...document.querySelectorAll('#preview79 .piece-custom svg')].every(x=>Array.from({length:12},(_,i)=>window.academyPiece(i,false,true)).some(p=>x.isEqualNode(p)))")
    a.evaluate("page('settings')")
    a.select_option('#pieceChoice','vector')
    a.evaluate("page('online')")
    assert a.evaluate("Array.from({length:12},(_,i)=>window.academyPiece(i)).every(p=>[...document.querySelectorAll('#preview79 .piece-custom svg')].some(x=>x.isEqualNode(p)))")
    assert not errors,errors
    a.wait_for_load_state('networkidle')
    b.close()
    print('PASS both piece sets, all twelve Academy pieces and saved preference')
