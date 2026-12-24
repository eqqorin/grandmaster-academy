"""Playwright premove integration tests. No remote moves or ratings."""
import os
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    a=b.new_page(viewport={'width':390,'height':844},service_workers='block')
    a.set_default_timeout(9000)
    errors=[]
    moves=['e2e4']
    sent=[]
    a.on('pageerror',lambda e:errors.append(str(e)))
    a.add_init_script('window.WebSocket=class {readyState=1;close(){}}')
    def route(r):
        if not r.request.url.split('?')[0].endswith('academy-public'):
            return r.abort()
        body=r.request.post_data_json
        if body['op']=='move':
            sent.append((body['version'],body['move']))
            moves.append(body['move'])
        data=dict(id='demo',side='w',white='White',black='Black',rated=True,
                  seconds=600,inc=0,white_ms=600000,black_ms=600000,
                  moves=moves,version=len(moves))
        if body['op']=='lobby':
            data=dict(active='demo')
        r.fulfill(json=data,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'})
    a.route('https://*.supabase.co/**',route)
    member_open(a,'http://127.0.0.1:8105/')
    def tap(board,move):
        for square in (move[:2],move[2:]):
            a.click('#'+board+' [data-square="'+square+'"]')
    a.evaluate("page('online')")
    for method in ['Escape','Cancel','right']:
        tap('liveBoard','g1f3')
        expect(a.locator('#liveBoard .preSquare')).to_have_count(2)
        if method=='Cancel':
            a.click('[data-draw-for="liveBoard"]')
            a.drag_and_drop('#liveBoard [data-square="b1"]','#liveBoard [data-square="c3"]')
            expect(a.locator('#liveBoard')).to_have_attribute('data-sketch','57-42')
            expect(a.locator('#liveBoard .preSquare')).to_have_count(2)
        if method=='Escape':a.keyboard.press('Escape')
        elif method=='Cancel':a.click('#boardPanel .premoveBar button')
        else:a.click('#liveBoard',button='right')
        expect(a.locator('#liveBoard .preSquare')).to_have_count(0)
    tap('liveBoard','g1f3')
    assert not sent
    moves.append('e7e5')
    expect(a.locator('#liveMoves')).to_contain_text('Nf3')
    assert sent==[(2,'g1f3')],sent
    tap('liveBoard','e4d5')
    moves.append('b8c6')
    expect(a.locator('#liveMoves')).to_contain_text('Nc6')
    expect(a.locator('#liveBoard .preSquare')).to_have_count(0)
    a.wait_for_timeout(1400)
    assert len(sent)==1,sent
    print('PASS online cancellation, legal submission once, conditional capture rejected')
    member_reload(a)
    expect(a.locator("#liveBoard")).to_be_visible()
    expect(a.locator("#liveMoves")).to_contain_text("Nc6")
    a.click("#focusOnline84")
    expect(a.locator("#myTime")).to_be_visible()
    expect(a.locator("#opTime")).to_be_visible()
    expect(a.locator("#gameActions")).to_be_hidden()
    a.keyboard.press("Escape")
    expect(a.locator("#gameActions")).to_be_visible()
    assert len(sent)==1
    print("PASS automatic match recovery without replaying a move, online focus and clocks")
    # New practice tab without an interrupted match.
    a.close()
    a=b.new_page(viewport={'width':390,'height':844},service_workers='block')
    a.on('pageerror',lambda e:errors.append(str(e)))
    a.route('https://*.supabase.co/**',lambda r:r.abort())
    member_open(a,'http://127.0.0.1:8105/')
    a.evaluate("page('arena')")
    a.click('#startSim')
    tap('aboard','e2e4')
    a.wait_for_selector('#responses strong')
    tap('aboard','g1f3')
    expect(a.locator('#aboard .preSquare')).to_have_count(2)
    a.locator('#responses button').last.click()
    expect(a.locator('#ahistory')).to_contain_text('Nf3')
    a.click('#areset')
    expect(a.locator('#aboard .preSquare')).to_have_count(0)
    assert not errors, errors
    print('PASS simulator and reset')
    cases=a.evaluate("""async()=>{
      const {Chess}=await import('./assets/chess.mjs');
      const {premoves}=await import('./premove.js?v=94');
      const root=document.createElement('div');
      document.body.append(root);
      const queue=premoves(root);
      function trial(fen,uci,reply,choice,ply=1){
        const g=new Chess(fen);
        const side=g.turn()==='w'?'b':'w';
        queue.waiting(true);
        queue.tap(g,side,uci.slice(0,2),1);
        queue.tap(g,side,uci.slice(2),1);
        if(choice)root.nextElementSibling.querySelector('select').value=choice;
        g.move(reply);
        return queue.take(g,side,ply)?.lan||null;
      }
      return [
        trial('4k3/8/8/8/8/8/8/4K2R b K - 0 1','e1g1','e8e7'),
        trial('4k3/P7/8/8/8/8/8/4K3 b - - 0 1','a7a8','e8d7','n'),
        trial('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1','e5d6','d7d5'),
        trial('k2r4/8/8/8/8/8/8/4K1N1 b - - 0 1','g1f3','d8e8'),
        trial('k5r1/8/8/8/8/8/8/4K1N1 b - - 0 1','g1f3','g8g1'),
        trial(undefined,'e7e5','e2e4',null,3),
        trial(undefined,'e7e5','e2e4')
      ];
    }""")
    assert cases==['e1g1','a7a8n','e5d6',None,None,None,'e7e5'],cases
    print('PASS castling, promotion, en passant, check, capture, stale ply and Black')
