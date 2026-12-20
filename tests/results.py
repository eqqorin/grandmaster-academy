"""Run against localhost:8105 with Playwright. All Supabase requests are intercepted."""
import os
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
    a=b.new_page(viewport={'width':390,'height':844},service_workers='block')
    a.set_default_timeout(5000)
    errors=[]
    a.on("pageerror",lambda e:errors.append(str(e)))
    a.route("https://*.supabase.co/**",lambda r:r.abort())
    member_open(a,'http://127.0.0.1:8105/')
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
    assert not errors,errors
    print('PASS mate dialog, crown, four actions')
