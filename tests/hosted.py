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
 for path in ['','?go=online','?go=watch','?go=coach','?go=guessElo','puzzle/?id=03SLJ']:
    a.goto('https://gmacademy.app/'+path,timeout=60000)
    if not path:
        expect(a.locator('#landing86')).to_be_visible()
        a.click('#next86')
        expect(a.locator('#analysis86')).to_contain_text('Checkmate')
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
        expect(a.locator('#registerPlayer')).to_be_visible()
        a.get_by_text('Already a member? Sign in').click()
    expect(a.locator('#google')).to_be_visible(timeout=25000)
    expect(a.locator('#credentials')).to_be_visible()
    assert a.evaluate("typeof page==='undefined'")
    assert not a.locator('main>section:visible:not(#account),#signupLevel,#streams,[data-page=streams]').count()
    assert not a.locator("#showmatch,#teamBoss,#championship,#banner68,#year,#sprint,[data-page=ghost],[data-page=variants],[data-page=rescueGame],[data-page=vision],[data-page=creator],[data-page=road],[data-page=course],[data-page=chessDNA],[data-page=retryGames]").count()
    assert a.locator('footer').text_content().find('v89')>=0
 for w in (320,390,768,1366):
    a.set_viewport_size(dict(width=w,height=844))
    assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
 assert not any(c.path.startswith(('/rest/v1/','/functions/v1/')) for c in calls)
 assert not errors,errors
 print("PASS live previews, screenshots, registration entry, guest lock, Google option, hidden gameplay, sign-in routes, shared puzzle, no data calls, four widths")
 b.close()
