"""Run against the local static server on port 8105 with CHROMIUM set."""
import os
from playwright.sync_api import sync_playwright, expect
from member_fixture import install, wait_member
from assets221 import audit

audit()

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
        expect(tab.locator('dialog')).to_have_count(0)
        expect(tab.locator('#landing86 a[href="/demo/"]')).to_have_count(0)
        expect(tab.locator('.actions86 > button')).to_have_text(['Try Interactive Demo'])
        expect(tab.locator('.actions86 .gold86')).to_have_id('tryMate')
        expect(tab.locator('#landing86 [data-auth=join]')).to_have_count(1)
        expect(tab.locator('#founding86 .gold86')).to_have_text('Create free account')
        expect(tab.locator('#landing86 [data-auth=login]')).to_have_count(1)
        expect(tab.locator('#bar90 .links86')).to_be_visible()
        expect(tab.locator('#landing86 .quick90')).to_have_count(0)
        expect(tab.locator('footer .social136 a[href^="https://"][target="_blank"][rel="noopener noreferrer"]')).to_have_count(5)
        expect(tab.locator('footer a')).to_have_count(8)
        controls = tab.locator('#closeMate,#close86,#zoom86')
        expect(controls).to_have_count(0)
        for i in range(2):
            tab.locator('[data-shot86]').nth(i).click()
            expect(tab.locator('#close86')).to_have_accessible_name('Close')
            tab.click('#zoom86')
            expect(tab.locator('#pan86.enlarge86')).to_be_visible()
            if i:
                tab.keyboard.press('Escape')
            else:
                tab.click('#close86')
            expect(controls).to_have_count(0)
        for path in ['about','privacy','terms']:
            link = f'a[href="/{path}/"]'
            expect(tab.locator('#landing86 '+link)).to_have_count(1)
            expect(tab.locator('footer '+link)).to_have_count(1)
        tab.click('#tryMate')
        expect(tab.locator('#closeMate')).to_have_accessible_name('Close')
        board = tab.locator('#mateBoard')
        expect(board.locator('button')).to_have_count(64)
        bounds = board.bounding_box()
        assert bounds['x'] >= 0 and bounds['x'] + bounds['width'] <= width
        assert bounds['y'] >= 0 and bounds['y'] + bounds['height'] <= 850
        board.locator('[data-at=c4] button').click()
        board.locator('[data-at=f7] button').click()
        expect(tab.locator('#mateStatus')).to_contain_text('Try again')
        board.locator('[data-at=h5] button').click()
        board.locator('[data-at=f7] button').click()
        expect(tab.locator('#mateStatus')).to_contain_text('Qxf7#')
        expect(board.locator('[data-at=f7] button')).to_have_attribute('aria-label','f7 White queen')
        tab.click('#resetMate')
        expect(board.locator('[data-at=h5] button')).to_have_attribute('aria-label','h5 White queen')
        for key in ['ArrowUp','ArrowRight','ArrowRight','ArrowRight','Enter',
                    'ArrowUp','ArrowUp','ArrowLeft','ArrowLeft','Enter']:
            tab.keyboard.press(key)
        expect(tab.locator('#mateStatus')).to_contain_text('Qxf7#')
        tab.keyboard.press('Escape')
        expect(tab.locator('dialog')).to_have_count(0)
        tab.click('#tryMate')
        expect(tab.locator('#mateStatus')).to_contain_text('Choose a white piece')
        tab.click('#closeMate')
        expect(controls).to_have_count(0)
        expect(tab.locator('dialog')).to_have_count(0)
        assert not set(loads).intersection({'account.js','auth220.html','members81.js'})
        for target in ['openings90','lesson86']:
            tab.click('#tryMate')
            expect(tab.locator('#mateDemo .quick90 button')).to_have_count(3)
            tab.click(f'#mateDemo [data-visit="{target}"]')
            expect(tab.locator('#'+target)).to_be_focused()
            expect(tab.locator('dialog')).to_have_count(0)
        tab.click('#language90')
        tab.click('#dismiss90')
        expect(tab.locator('dialog')).to_have_count(0)
        for selector, action in [('#login86','login'),('#founding86 button[data-auth=join]','join'),
                                 ('#login86','login'),('#founding86 button[data-auth=join]','join')]:
            tab.click(selector)
            expect(tab).to_have_url(BASE)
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
        expect(tab.locator('dialog')).to_have_count(0)
        for _ in range(2):
            tab.click('#activityBell')
            expect(tab.locator('#activityPanel[open]')).to_be_visible()
            tab.click('#closeActivity')
            expect(tab.locator('#activityPanel')).to_have_count(0)
        bar = '.royal-bottom' if width < 721 else '.rail77'
        categories = ['Play','Puzzles','Learn','Tools','Community']
        expect(tab.locator(bar+' button')).to_have_text(categories)
        for label,route in zip(categories,['variants','paths','study','analysisBoard','players']):
            tab.locator(bar).get_by_role('button',name=label,exact=True).click()
            expect(tab.locator('#tools62 details[open] summary')).to_have_text(label)
            tab.click('#tools62 [data-page="'+route+'"]')
            expect(tab.locator('main>section')).to_have_id(route)
            expect(tab.locator('#tools62')).to_have_count(0)
        tab.locator(bar).get_by_role('button',name='Play',exact=True).click()
        tab.click('#tools62 [data-page="custom"]')
        expect(tab.locator('#custom119[open]')).to_be_visible()
        tab.click('#closeCustom119')
        expect(tab.locator('#custom119')).to_have_count(0)
        tab.click('#drawer71' if width < 721 else '#myAccount78')
        expect(tab.locator('#tools62 details[open] summary')).to_have_text('Profile')
        tab.click('#tools62 [data-page="journal84"]')
        expect(tab.locator('main>section')).to_have_id('journal84')
        tab.click('.homeLink77')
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
    writes = []
    def backend(route):
        endpoint = route.request.url.split('?')[0].split('/')[-1]
        if endpoint == 'academy_first_profile' and route.request.method == 'POST':
            writes.append(route.request.post_data_json)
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
    tab.fill('#name81','Guest123')
    tab.check('#profile81 [value="800"]')
    tab.check('#profile81 [name=age13]')
    tab.click('#profile81 button[type=submit]')
    expect(tab.locator('#setupStatus81')).to_contain_text('Guest')
    assert not writes
    tab.fill('#name81','LocalFixture')
    responses['academy_membership']['handle']='LocalFixture'
    tab.click('#profile81 button[type=submit]')
    wait_member(tab)
    expect(tab.locator('#welcome81,#account,#gameReview')).to_have_count(0)
    expect(tab.locator('#home')).to_be_visible()
    assert writes == [{'player_name':'LocalFixture','starting_rating':800,'age_13_plus':True}]
    expect(tab.locator('#welcomeIssue221')).to_be_visible()
    responses['academy_welcome111'] = {'sender':'Eqqo','body':'Welcome','unread':True}
    tab.locator('#welcomeIssue221').get_by_text('Check again').click()
    expect(tab.locator('#welcomeIssue221')).to_be_hidden()
    expect(tab.locator('#welcomeLink111')).to_contain_text('Eqqo')
    tab.evaluate('page("account")')
    assert len(writes)==1
    tab.click('#logout')
    expect(tab.locator('#landing86')).to_be_visible()
    expect(tab.locator(PRIVATE)).to_have_count(0)
    assert not errors, errors
    print('PASS first profile, Home and logout')
    browser.close()
