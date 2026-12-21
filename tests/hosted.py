"""Public deployment check. Never create or sign in an account here."""
import os
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 opts=dict(executable_path=os.getenv("CHROMIUM"),args=['--no-sandbox'])
 if os.getenv('TEST_PROXY'):
    opts.update(proxy={'server':os.environ['HTTPS_PROXY']},args=['--no-sandbox','--ignore-certificate-errors'])
 b=p.chromium.launch(**opts)
 a=b.new_page(ignore_https_errors=bool(os.getenv('TEST_PROXY')),service_workers='block',viewport={'width':390,'height':844})
 a.set_default_timeout(20000)
 errors=[];calls=[]
 a.on("pageerror",lambda e:errors.append(str(e)))
 a.on('request',lambda r:calls.append(urlsplit(r.url)))
 marketing=['?si=short','?ttclid=short','?utm_source=instagram&igsh=link','#home']
 for path in marketing+['','?go=online']:
    a.goto('https://gmacademy.app/'+path,timeout=60000)
    if path in marketing:
        expect(a.locator('#landing86')).to_be_visible()
        expect(a.locator('#loginForm')).to_be_hidden()
        continue
    if not path:
        expect(a.locator('#landing86')).to_be_visible()
        a.click('#next86')
        expect(a.locator('#analysis86')).to_contain_text('Checkmate')
        a.click('#retry90')
        a.click('#advance86')
        expect(a.locator('#tip86')).to_contain_text('Qe7')
        for shot in a.locator('[data-shot86]').all():
            shot.click()
            assert a.locator('#shot86 img').evaluate("async img=>{await img.decode();return img.naturalWidth>1000}")
            a.click('#zoom86');a.click('#close86')
        for w in (320,390,768,1366):
            a.set_viewport_size(dict(width=w,height=844))
            assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
        a.locator('[data-auth=join]').first.click()
        expect(a.locator('#access90')).to_be_visible()
        expect(a.locator('#registerPlayer')).to_be_visible()
        a.get_by_text('Already a member? Sign in').click()
    expect(a.locator('#google')).to_be_visible(timeout=25000)
    expect(a.locator('#credentials')).to_be_visible()
    assert a.evaluate("typeof page==='undefined'")
    assert not a.locator('main>section:visible:not(#account),#signupLevel,#streams,[data-page=streams]').count()
    assert not a.locator("#showmatch,#teamBoss,#championship,#banner68,#year,#sprint,[data-page=ghost],[data-page=variants],[data-page=rescueGame],[data-page=vision],[data-page=creator],[data-page=road],[data-page=course],[data-page=chessDNA],[data-page=retryGames]").count()
    assert a.locator('footer').text_content().find('v96')>=0
 for w in (320,390,768,1366):
    a.set_viewport_size(dict(width=w,height=844))
    assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
 assert not any(c.path.startswith(('/rest/v1/','/functions/v1/')) for c in calls)
 assert not errors,errors
 print("PASS live previews, screenshots, modal, online lock, Google, four widths and no private data calls")
 for path,selector in [('puzzle/?id=0000H','#board [data-square=d5]'),('?go=opening-0-w','#train'),('?go=tactics','#tactics'),('?go=guessElo','#guessStage88'),('?go=rush','#rushStart'),('?go=coach','#coach')]:
    a.goto('https://gmacademy.app/'+path,timeout=60000)
    expect(a.locator(selector)).to_be_visible(timeout=18000)
    assert a.evaluate('academyLocalProfile==="guest"')
    assert a.evaluate('document.documentElement.scrollWidth<=innerWidth')
    if path.startswith('puzzle/'):
        a.click(selector);a.click('#board [data-square=g2]')
        expect(a.locator('#streak')).to_contain_text('1 solved')
        a.reload()
        expect(a.locator('#side')).to_have_text("Complete")
 a.evaluate("page('online')")
 expect(a.locator('#access90')).to_be_visible()
 expect(a.locator('#online')).to_be_hidden()
 assert not any(c.path.startswith(('/rest/v1/','/functions/v1/')) for c in calls),[c.path for c in calls if 'supabase' in c.hostname]
 assert not errors,errors
 print("PASS live shared puzzle, local save, openings, tactics, Guess the Elo, Rush, coach and guest online gate")
 b.close()
