"""Guest preview, registration handoff, sensitive links and member bypass."""
import os
from playwright.sync_api import sync_playwright, expect
from member_fixture import member_open
url='http://127.0.0.1:8105/'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    a=browser.new_page(viewport=dict(width=1366,height=890),service_workers='block',reduced_motion='reduce')
    a.set_default_timeout(8000)
    errors=[];calls=[];scripts=[]
    a.on('pageerror',lambda e:errors.append(str(e)))
    a.on('request',lambda req:scripts.append(req.url.split('/')[-1]) if req.resource_type=='script' else None)
    def auth(r):
        req=r.request
        headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}
        if req.method=='OPTIONS':return r.fulfill(json={},headers=headers)
        name=req.url.split('?')[0].split('/')[-1]
        calls.append(name)
        if name=='settings':return r.fulfill(json=dict(external=dict(google=True)),headers=headers)
        if name=='signup':
            assert set(req.post_data_json)=={'email','password'}
            return r.fulfill(json={},headers=headers)
        return r.abort()
    a.route('https://*.supabase.co/**',auth)
    def locked():
        assert a.evaluate("typeof page==='undefined' && typeof arena85==='undefined' && typeof academyReview==='undefined' && document.body.classList.contains('locked81')")
        assert not a.locator('main>section:visible:not(#account)').count()
        assert not a.locator('script[src*="arena.js"],script[src*="online.js"],script[src*="review.js"]').count()
    a.goto(url)
    expect(a.locator('#landing86')).to_be_visible()
    expect(a.locator('#loginForm')).to_be_hidden()
    expect(a.locator('.free86')).to_have_text('100% free. No subscriptions. No advertisements.')
    expect(a.locator('.honors86 strong')).to_have_text(['Founding Member','Academy Pioneer','First Generation'])
    assert a.locator('.word86 img').evaluate('img=>img.naturalWidth===192')
    locked()
    for w in [320,375,390,430,731,768,875,1024,1366]:
        a.set_viewport_size(dict(width=w,height=870))
        assert a.evaluate('''document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('#landing86 button,.diagram86,#landing86 h1,.free86')].filter(e=>e.offsetWidth).every(e=>e.getBoundingClientRect().right<=innerWidth+1 && e.getBoundingClientRect().left>=0 && e.scrollWidth<=e.clientWidth+1)'''),w
        assert a.locator('#review86').evaluate("b=>Math.abs(b.clientWidth-b.clientHeight)<2")
    for w in (1366,390):
        a.set_viewport_size(dict(width=w,height=860))
        a.locator('[data-ply86="1"]').click()
        expect(a.locator('#analysis86')).to_contain_text("Blunder")
        expect(a.locator('#review86>div')).to_have_count(64)
        assert not a.locator('.diagram86 button,.diagram86 [draggable]').count()
        expect(a.locator('#review86>div>svg')).to_have_count(32)
        a.click('#next86')
        expect(a.locator('#analysis86')).to_contain_text("Checkmate")
        expect(a.locator('#review86>div>svg')).to_have_count(31)
        expect(a.locator('#next86')).to_be_disabled()
        a.click('#prev86')
        a.keyboard.press('ArrowLeft')
        expect(a.locator('#prev86')).to_be_disabled()
        a.click('.pitch86 [data-visit]')
        a.click('[data-step86="0"]')
        expect(a.locator('#retry86>svg path')).to_have_count(2)
        a.click('#advance86')
        expect(a.locator('#tip86')).to_contain_text('Qe7')
        a.click('#advance86')
        expect(a.locator('#tip86')).to_contain_text('Na5')
        a.click('#advance86')
        expect(a.locator('#tip86')).to_contain_text('Two attackers')
        for idx,shot in enumerate(a.locator('[data-shot86]').all()):
            shot.click()
            expect(a.locator('#shot86')).to_be_visible()
            a.wait_for_function("document.querySelector('#shot86 img').naturalWidth>1000")
            a.click('#zoom86')
            assert a.locator('#pan86').evaluate('el=>el.scrollWidth>el.clientWidth')
            a.click('#zoom86')
            assert a.locator('#pan86').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
            if idx:a.click('#close86')
            else:a.keyboard.press('Escape')
            expect(a.locator('#shot86')).to_be_hidden()
        locked()
    assert not any(s.startswith(('arena.js','online.js','review.js','stockfish.js')) for s in scripts)
    assert set(calls)=={'settings'},calls
    print("PASS preview, diagrams, controls, screenshots, pricing, nine viewport widths, no gameplay or member requests")
    a.locator('[data-auth=join]').first.click()
    expect(a.locator('#registerPlayer')).to_be_visible()
    expect(a.locator('#google')).to_be_visible()
    expect(a.locator('#passwordLogin')).to_be_hidden()
    a.fill('#email','example@example.invalid')
    a.fill('#playerPassword','example-password')
    a.press('#playerPassword','Enter')
    expect(a.locator('#cloudInfo')).to_contain_text('inbox')
    assert calls.count('signup')==1 and 'token' not in calls
    a.get_by_text('Already a member? Sign in').click()
    expect(a.locator('#passwordLogin')).to_be_visible()
    a.click('#back86')
    expect(a.locator('#landing86')).to_be_visible()
    a.click('#login86')
    expect(a.locator('#credentials')).to_be_visible()
    for link in ['?account=1','?go=arena','?go=online','?play=test','#study=test','?puzzle=abc','?error=access_denied']:
        a.goto(url+link)
        expect(a.locator('#landing86')).to_have_count(0)
        expect(a.locator('#credentials')).to_be_visible()
        locked()
    a.goto(url+'?utm_source=tiktok&utm_campaign=first')
    expect(a.locator('#landing86')).to_be_visible()
    member_open(a,url)
    expect(a.locator('#landing86')).to_have_count(0)
    expect(a.locator('#home')).to_be_visible()
    a.evaluate("page('arena')")
    expect(a.locator('#aboard [data-square]')).to_have_count(64)
    assert not errors,errors
    print('PASS signup, Enter, sign-in, back, marketing and deep links, member home and practice board')
    browser.close()
