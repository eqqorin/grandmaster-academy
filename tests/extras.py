"""Local practice, variant wins, replay, timing, and navigation."""
import os, re
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    a=b.new_page(service_workers='block',viewport=dict(width=390,height=844))
    a.clock.install()
    a.route('https://*.supabase.co/**',lambda r:r.abort())
    errors=[]
    a.on('pageerror',lambda e:errors.append(str(e)))
    a.set_default_timeout(4000)
    member_open(a,'http://127.0.0.1:8105/')
    a.evaluate("page('vision')")
    a.click('#vision button:text-is("Play as Black")')
    expect(a.locator('#vision .sq').first).to_have_attribute('data-square','h1')
    a.click('#vision button:text-is("Start")')
    expect(a.get_by_role('button',name='Start',exact=True)).to_be_disabled()
    goal=a.inner_text('#vision .prompt78').split()[1]
    a.click('#vision [data-square='+('a1' if goal!='a1' else 'b1')+']')
    a.click('#vision [data-square='+goal+']')
    expect(a.locator('#vision')).to_contain_text('1 correct · 1 missed')
    a.clock.fast_forward(31000)
    expect(a.locator('#vision')).to_contain_text('Time’s up · 1 correct')
    a.evaluate("page('captures')")
    for n in range(3,8):
        a.select_option('#captures select',str(n))
        expect(a.locator('#captures button:text-is("Hint")')).to_have_count(0)
        line=a.evaluate('''async()=>{
            const {solution}=await import('./games78.js?v=96');
            const pos={};
            for(const cell of document.querySelectorAll('#captures .sq')){
              const [sq,piece]=cell.getAttribute('aria-label').split(' ');
              if(piece)pos[sq]=({Knight:'n',Rook:'r',Bishop:'b'})[piece];
            }
            return solution(pos);
        }''')
        assert len(line)==n-1
        for cells in line:
            for cell in cells: a.click('#captures [data-square='+cell+']')
        expect(a.locator('#captures .prompt78')).to_have_text('Solved!')
        a.click('#captures button:text-is("Undo")')
        expect(a.locator('#captures .prompt78')).to_have_text('2 pieces left')
    print('PASS timed vision and capture drills, three to seven pieces, no hints and undo')
    a.evaluate("page('variants')")
    a.select_option('#variants [aria-label=Opponent]','both')
    def line(moves):
        for move in moves.split():
            for dest in (move[:2],move[2:]): a.click('#variants [data-square='+dest+']')
    line('e2e4 f7f5 d1h5 g7g6 h5g6 h7g6 e4f5 d7d5 f1b5')
    expect(a.locator('#mateReason')).to_have_text('Three-check')
    expect(a.locator('#mateHeading')).to_have_text('White wins')
    a.click('#mateResult .primary')
    a.select_option('#variants [aria-label=Variant]','hill')
    line('e2e4 a7a6 e1e2 a6a5 e2e3 b7b6 e3d4')
    expect(a.locator('#mateReason')).to_have_text('King of the Hill')
    a.click('#mateResult .primary')
    a.select_option('#variants [aria-label=Opponent]','bot')
    line('e2e4')
    expect(a.locator('#variants .prompt78')).to_contain_text('White to move')
    assert not errors,errors
    print('PASS Three-check, King of the Hill, replay and bot response')
