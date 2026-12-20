"""Local lobby fixtures, no production players or traffic."""
import os
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    a=b.new_page(service_workers='block',viewport=dict(width=1353,height=900))
    a.set_default_timeout(6000)
    errors=[];requests=[]
    a.on('pageerror',lambda e:errors.append(str(e)))
    def api(r):
        if not r.request.url.split('?')[0].endswith('academy-public'):return r.abort()
        op=r.request.post_data_json['op']
        requests.append(op)
        if op not in ('lobby','leaders'):return r.abort()
        data=dict(name='Member',rating=1200,stats=dict(wins=2,draws=1,games=3),history=[dict(stamp='2026-12-19T09:23:00Z',opponent='Bravo',opponentCode='US',seconds=180,inc=2,white=True,result='1-0',reason='Resignation',id=str(n)) for n in range(6)],leaders=[])
        data['history'][1].update(result='1/2-1/2',reason='Agreement',white=False)
        r.fulfill(json=data,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'})
    a.route('https://*.supabase.co/**',api)
    member_open(a,'http://127.0.0.1:8105/?go=online')
    expect(a.locator('#netState')).to_contain_text("Ready")
    expect(a.locator('#reconnect')).to_be_hidden()
    expect(a.locator('#record79')).to_contain_text('1 draw')
    assert '1 draws' not in a.inner_text('#record79')
    expect(a.locator('#gamesList .history80:visible')).to_have_count(5)
    expect(a.locator('#gamesList .Draw')).to_have_count(1)
    row=a.locator('#gamesList .history80').first
    expect(row).to_contain_text('3 min + 2 sec')
    expect(row.locator('time')).to_contain_text(':23')
    expect(row.locator('.white80')).to_contain_text('Member')
    expect(row.locator('.black80')).to_contain_text('Bravo')
    expect(row.locator('svg')).to_have_attribute('aria-label','United States')
    a.wait_for_function("document.querySelector('#gamesList .flag80 use').getBBox().width > 0")
    a.click('#history79')
    expect(a.locator('#gamesList .history80:visible')).to_have_count(6)
    a.click('#flip79')
    expect(a.locator('#preview79 .sq').first).to_have_attribute('data-square','h1')
    expect(a.locator('#preview79 .piece-custom')).to_have_count(32)
    for slot in a.locator('#quick79 button').all():
        slot.click()
        expect(slot).to_have_attribute("aria-pressed","true")
        expect(a.locator('#quick79 button[aria-pressed=true]')).to_have_count(1)
        expect(a.locator('#pace')).to_have_text(slot.get_attribute("aria-label"))
    expect(a.locator('#casual')).to_be_enabled()
    expect(a.locator('#instantAI')).to_be_hidden()
    a.click('#moreClocks79')
    a.click('#clockOptions [aria-label="3 min + 2 sec"]')
    expect(a.locator('#casual')).to_be_enabled()
    for w in [320,390,720,768,980,981,1024,1353,2048]:
        a.set_viewport_size(dict(width=w,height=844))
        assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
    member_open(a,'http://127.0.0.1:8105/?play=guest#play=12345678-1234-1234-1234-123456789abc')
    expect(a.locator('#roomCode')).to_be_visible()
    expect(a.locator('#join')).to_be_visible()
    assert not errors and not {'join','queue','friend'}.intersection(requests),(errors,requests)
    print('PASS lobby history, singular record, preview, 12 presets, 9 widths, no unintended submission')
