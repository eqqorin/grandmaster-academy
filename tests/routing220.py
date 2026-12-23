"""Run against the local static server on port 8105 with CHROMIUM set."""
import os
from playwright.sync_api import sync_playwright, expect
from member_fixture import install, wait_member

BASE = 'http://127.0.0.1:8105/'
PRIVATE = 'main>section,#welcome81,#lounge96,#sheet96,#sync,#nav,#account'
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--no-sandbox'])
    for width in [390, 1280]:
        tab = browser.new_page(viewport={'width':width,'height':850}, service_workers='block')
        tab.set_default_timeout(6000)
        errors, loads = [], []
        tab.on('pageerror', lambda error: errors.append(str(error)))
        tab.on('request', lambda request: loads.append(request.url.split('/')[-1].split('?')[0]))
        tab.route('https://**/*', lambda route: route.fulfill(json={}))
        tab.add_init_script("""new MutationObserver(records=>{
          for(const r of records)for(const n of r.addedNodes)
            if(n.nodeType===1 && (n.matches('main>section,#welcome81,#sync,#lounge96') ||
              n.querySelector('main>section,#welcome81,#sync,#lounge96'))) window.privateSeen=true;
        }).observe(document,{subtree:true,childList:true})""")
        tab.goto(BASE)
        expect(tab.locator('#landing86')).to_be_visible()
        expect(tab.locator('#access90,#credentials,'+PRIVATE)).to_have_count(0)
        assert not set(loads).intersection({'account.js','auth220.html','members81.js'})
        for action in ['login','join','login']:
            tab.locator('[data-auth='+action+']').first.click()
            expect(tab.locator('#access90[open]')).to_be_visible()
            expect(tab.locator('#years131' if action=='join' else '#passwordLogin')).to_be_visible()
            expect(tab.locator(PRIVATE)).to_have_count(0)
            tab.click('#dismissAccount90')
            expect(tab.locator('#access90,#credentials')).to_have_count(0)
        assert not tab.evaluate('!!window.privateSeen')
        tab.goto(BASE+'?go=gameReview')
        expect(tab.locator('#access90[open]')).to_be_visible()
        assert not tab.evaluate('!!window.privateSeen')
        assert not set(loads).intersection({'setup220.html','member220.html','dashboard.js','online.js'})
        install(tab)
        tab.goto(BASE+'?go=coach')
        wait_member(tab)
        expect(tab.locator('#coach')).to_be_visible()
        assert 'setup220.html' not in loads
        for view in ['home','gameReview','settings','account','online','study','arena','home']:
            tab.evaluate('id=>page(id)',view)
            expect(tab.locator('main>section')).to_have_count(1)
            expect(tab.locator('main>section')).to_have_id(view)
            expect(tab.locator('#welcome81,#access90,#lounge96,#sheet96')).to_have_count(0)
        tab.click('#showLobby96')
        expect(tab.locator('#lounge96')).to_be_visible()
        tab.click('#hideLobby96')
        expect(tab.locator('#lounge96,#sheet96')).to_have_count(0)
        assert not errors, errors
        tab.close()
        print('PASS landing, auth, protected links, member routes and chat',width)
    tab = browser.new_page(service_workers='block')
    tab.set_default_timeout(8000)
    loads, errors = [], []
    tab.on('pageerror', lambda e: errors.append(str(e)))
    tab.on('request', lambda r: loads.append(r.url.split('/')[-1]))
    player = {'id':'00000000-0000-0000-0000-000000000001','email':'new@example.invalid'}
    responses = {
        'token': {'access_token':'fixture','refresh_token':'fixture','user':player},
        'user': player, 'academy_membership': {'verified':True},
        'academy_first_profile': True, 'academy_progress': [], 'save_academy_v81': 1
    }
    def backend(route):
        endpoint = route.request.url.split('?')[0].split('/')[-1]
        route.fulfill(json=responses.get(endpoint,{}))
    tab.route('https://**/*', backend)
    tab.goto(BASE)
    tab.click('#login86')
    tab.fill('#email',player['email'])
    tab.fill('#playerPassword','local-fixture')
    tab.click('#passwordLogin')
    expect(tab.locator('#welcome81[open]')).to_be_visible()
    expect(tab.locator('main>section,#sync,#account,#nav')).to_have_count(0)
    assert 'member220.html' not in loads
    tab.fill('#name81','LocalFixture')
    tab.check('#profile81 [value="800"]')
    tab.check('#profile81 [name=age13]')
    responses['academy_membership']['handle']='LocalFixture'
    tab.click('#profile81 button[type=submit]')
    wait_member(tab)
    expect(tab.locator('#welcome81,#account,#gameReview')).to_have_count(0)
    expect(tab.locator('#home')).to_be_visible()
    tab.evaluate('page("account")')
    tab.click('#logout')
    expect(tab.locator('#landing86')).to_be_visible()
    expect(tab.locator(PRIVATE)).to_have_count(0)
    assert not errors, errors
    print('PASS first profile, Home and logout')
    browser.close()
