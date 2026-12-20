"""Run against localhost:8105 with Playwright. All Supabase requests are intercepted."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
    a=b.new_page(viewport={'width':390,'height':844},service_workers='block')
    a.set_default_timeout(5000)
    errors=[]
    signups=[]
    a.on("pageerror",lambda e:errors.append(str(e)))
    def route(r):
        if '/auth/v1/signup' in r.request.url:
            signups.append(r.request.post_data_json['data']['academy_level'])
            r.fulfill(json={},headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'})
        else:
            r.abort()
    a.route("https://*.supabase.co/**",route)
    a.goto('http://127.0.0.1:8105/')
    for action in ['View board','Play again','New game','Review game']:
        a.evaluate("page('arena')")
        if not a.is_visible('#pgnbox'):a.click('#arenaImport summary')
        a.fill('#pgnbox','1. f3 e5 2. g4 Qh4#')
        a.click('#pgnin')
        expect(a.locator('#mateResult')).to_contain_text('Black wins')
        expect(a.locator('#aboard [data-square=e8] .mateCrown')).to_be_visible()
        a.click('#mateResult button:text-is("'+action+'")')
        if action=='Review game':
            expect(a.locator('#gameReview')).to_be_visible()
            assert 'Qh4#' in a.input_value('#reviewPGN')
        elif action=='View board':
            expect(a.locator('.mateCrown')).to_be_visible()
        else:
            expect(a.locator('#aboard .mateCrown')).to_have_count(0)
    a.evaluate("page('account')")
    a.fill('#email','local@example.invalid')
    a.fill('#playerPassword','examplePassword106!')
    a.click('#registerPlayer')
    expect(a.locator('#signupLevel')).to_be_visible()
    assert not signups
    a.select_option('#signupLevel','1200')
    a.click('#registerPlayer')
    a.wait_for_timeout(400)
    assert signups==['1200'],signups
    assert not errors,errors
    print('PASS mate dialog, crown, four actions and signup selection')
