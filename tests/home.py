"""Check the play-first layout, links and board against the bundled chess rules."""
import os
from playwright.sync_api import sync_playwright,expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    a = browser.new_page(viewport=dict(width=1348,height=920),service_workers="block")
    errors = []
    a.on("pageerror",lambda e:errors.append(str(e)))
    a.route("https://*.supabase.co/**",lambda r:r.abort())
    a.set_default_timeout(4500)
    a.goto("http://127.0.0.1:8105/")
    assert a.evaluate("""async () => {
      const {Chess} = await import('./assets/chess.mjs');
      const board = new Chess();
      for (const move of ['e4','e5','Nf3','Nc6','Bc4']) board.move(move);
      const squares = [...document.querySelectorAll('#demo77 [data-square]')];
      return squares.length===64 && squares.every((s,i)=>{
        const expected = board.get(s.dataset.square);
        if (s.dataset.square !== "abcdefgh"[i%8]+(8-(i>>3))) return false;
        if (!expected) return !s.childElementCount;
        const name = expected.color==='w' ? expected.type.toUpperCase() : expected.type;
        return s.firstElementChild.isEqualNode(academyPiece('KQRBNPkqrbnp'.indexOf(name)));
      });
    }"""
    )
    for w,h in [(320,568),(375,667),(390,844),(440,956),(720,900),(721,768),(768,1024),(1024,768),(1348,920),(1920,1080)]:
        a.set_viewport_size(dict(width=w,height=h))
        a.evaluate("window.scrollTo(0,0)")
        expect(a.locator('.first77 button')).to_be_visible()
        assert a.evaluate("document.documentElement.scrollWidth<=innerWidth"),w
        hero=a.locator('#demo77').bounding_box()
        cta=a.locator('.first77 button').bounding_box()
        assert abs(hero['height']-hero['width'])<1
        if w<=720:
            expect(a.locator('.rail77')).to_be_hidden()
            expect(a.locator('.royal-bottom button')).to_have_count(5)
            assert hero['y']+hero['height']<=cta['y']
            assert cta['y']+cta['height']<=a.locator('.royal-bottom').bounding_box()['y'],w
        else:
            expect(a.locator('.rail77')).to_be_visible()
            assert hero['x']+hero['width']<cta['x'] and cta['y']<hero['y']+hero['height']
            assert a.locator('.academy-install-bar').bounding_box()['width']<hero['x']
        assert a.evaluate("!document.querySelector('#home .training62,#home .lesson62,#navChoice')")
    print('PASS ten screen sizes, legal Italian Game board, desktop and mobile play layout')
    for key,id in [('play','online'),('puzzle','tactics'),('learn','paths'),('train','dailyThree'),
                   ('watch','watch'),('community','players'),('help','support'),('settings','settings')]:
        a.click('[data-icon='+key+']')
        expect(a.locator('#'+id)).to_be_visible()
        a.click('.homeLink77')
        expect(a.locator('#home')).to_be_visible()
    a.click('.join77.guest77')
    expect(a.locator('#email')).to_be_focused()
    expect(a.locator('#signupLevel')).to_be_visible()
    a.click('.login77')
    expect(a.locator('#signupLevel')).to_be_hidden()
    expect(a.locator('#email')).to_be_focused()
    for key,selector in [('library','#openingDrills [data-lesson]'),('progress','#royalXPBar')]:
        a.click('.rail77 [data-icon=more]')
        a.click('#nav [data-page='+key+']')
        expect(a.locator(selector)).to_be_visible()
    a.click('.homeLink77')
    for img in a.locator('#home .art77').all():
        img.scroll_into_view_if_needed()
        assert img.evaluate("async i=>{await i.decode();return i.naturalWidth>0}")
    assert not errors,errors
    print('PASS desktop destinations, account entry, progress, opening drills, original illustrations')
