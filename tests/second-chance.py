"""Run an engine review, replay both branches and move time forward between visits."""
import os
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    a=b.new_page(service_workers='block',viewport=dict(width=390,height=844))
    a.route('https://*.supabase.co/**',lambda r:r.abort())
    a.add_init_script("""const now=Date.now.bind(Date);
        Date.now=()=>now()+86400000*Number(sessionStorage.testOffset||0);""")
    a.set_default_timeout(7000)
    errors=[]
    a.on('pageerror',lambda e:errors.append(str(e)))
    member_open(a,"http://127.0.0.1:8105/")
    def home(): a.evaluate("page('home')")
    for target in [500,900,1300,1700,2100,2500]:
        a.select_option('#range79',str(target))
        expect(a.locator('#solve78')).to_be_enabled()
        rating=int(a.inner_text('#puzzleTitle78').split(' · ')[1])
        assert abs(rating-target)<60,(target,rating)
        a.click('#solve78')
        expect(a.locator('#lab')).to_be_visible()
        expect(a.locator('#labDifficulty')).to_have_value(str(target))
        expect(a.locator('#level')).to_contain_text('Difficulty '+str(rating))
        home()
    member_reload(a)
    expect(a.locator('#range79')).to_have_value("2500")
    expect(a.locator('#themeChoice')).to_have_value("amethyst")
    a.evaluate("page('settings')")
    a.select_option('#themeChoice','forest')
    member_reload(a)
    expect(a.locator('#themeChoice')).to_have_value("forest")
    print('PASS six difficulties, matching practice target and saved board preference')
    a.click('#import78')
    a.fill('#text66','1. f3 e5 2. g4 Qh4#')
    a.select_option('#importSide79','w')
    a.click('#paste66 button[value=review]')
    expect(a.locator('#reviewStatus')).to_contain_text('Review complete',timeout=42000)
    home()
    expect(a.locator('#focusTitle79')).to_have_text("Second chance")
    fen=a.locator('#puzzle78').get_attribute('data-fen')
    def card():
        return a.evaluate("fen=>JSON.parse(localStorage.getItem('gm-drills66:00000000-0000-0000-0000-000000000001')).cards.find(c=>c.fen===fen)",fen)
    assert card()['san']=='g4',card()
    answer=card()['bestU']
    def solve():
        a.click('#solve78')
        expect(a.locator('#retryGames')).to_be_visible()
        expect(a.locator('#compare79')).to_have_count(0)
        assert card()['best'] not in a.inner_text('#insight66').split()
        for sq in [answer[:2],answer[2:4]]:
            a.click('#board66 [data-square='+sq+']')
        expect(a.locator('#compare79')).to_be_visible()
    solve()
    expect(a.locator('#insight66')).to_contain_text("prevents mate")
    a.click('#compare79 [aria-label="Your game · Qh4#"]')
    expect(a.locator('#turn66')).to_have_text('Checkmate')
    a.locator('#compare79 [data-line=Stockfish] button').first.click()
    expect(a.locator('#turn66')).to_contain_text("Black to move")
    a.click('#compare79 button:text-is("Before")')
    expect(a.locator('#turn66')).to_contain_text("White to move")
    assert card()['repetitions']==1
    print("PASS completed Stockfish review, personal Home position, hidden solution, game and engine branches")
    for offset,step,interval in [(1,2,3),(4,3,7),(11,4,None)]:
        a.evaluate("n=>sessionStorage.testOffset=n",offset)
        member_reload(a)
        expect(a.locator('#focusTitle79')).to_have_text("Second chance")
        expect(a.locator('#puzzle78')).to_have_attribute('data-fen',fen)
        solve()
        row=card()
        assert row['repetitions']==step,row
        assert row['dueDay']==(a.evaluate('Math.floor(Date.now()/86400000)')+interval if interval else None)
    expect(a.locator('#insight66')).to_contain_text('remembered')
    a.click('#insight66 button:text-is("Play it out against Stockfish")')
    expect(a.locator('#arena')).to_be_visible()
    expect(a.locator('#amode')).to_have_value("engine")
    expect(a.locator('#apos')).to_have_value(fen)
    assert not errors,errors
    print("PASS simulated return after 1, 3 and 7 days, with persistent recall progress")
