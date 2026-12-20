"""Use STAGE=1 to serve candidate files on the allowed origin before release."""
import os
from pathlib import Path
from urllib.parse import urlsplit, unquote
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 a=b.new_page(ignore_https_errors=bool(os.getenv('TEST_PROXY')),service_workers='block',viewport={'width':390,'height':844})
 a.set_default_timeout(18000)
 errors=[]
 a.on("pageerror",lambda e:errors.append(str(e)))
 if os.getenv("STAGE"):
    def local(r):
        path=Path(unquote(urlsplit(r.request.url).path).lstrip("/") or "index.html").resolve()
        assert Path.cwd() in path.parents
        r.fulfill(path=path)
    a.route("https://gmacademy.app/**",local)
 a.goto("https://gmacademy.app/")
 expect(a.locator("#royalOnline")).not_to_have_text("—",timeout=17000)
 print(a.inner_text('.activity62'),flush=True)
 a.click('.royal-bottom [data-destination=more]')
 a.click('#nav details:has([data-page=realm]) summary')
 a.click('#nav [data-page=realm]')
 expect(a.locator('.zone')).to_have_count(3,timeout=16000)
 a.click('[data-panel=rivals]')
 expect(a.locator('#realmContent')).to_contain_text('Sign in',timeout=16000)
 a.click('[data-panel=career]')
 expect(a.locator('#realmContent input')).to_be_visible(timeout=16000)
 a.fill('#realmContent input','NoSuchUser43988')
 a.click('button:text-is("Find player")')
 expect(a.locator('#realmContent')).to_contain_text('No profile found',timeout=16000)
 print("PASS territories, guest privacy and profile search",flush=True)
 a.click('.royal-bottom [data-destination=more]')
 assert not a.locator('#nav [data-page=hall],#hall').count()
 a.click('#nav details:has([data-page=championship]) summary')
 a.click('#nav [data-page=championship]')
 expect(a.locator('#championship')).to_contain_text('Championship standings',timeout=17000)
 a.click('.royal-bottom [data-destination=online]')
 expect(a.locator('#netState')).to_contain_text('Ready')
 if os.getenv('STAGE'):
    a.click('#invite')
    a.wait_for_selector('#shareUrl')
    a.click('button:text-is("Cancel")')
    a.click('button:text-is("Back to lobby")')
    expect(a.locator('#netState')).to_contain_text('Ready')
 a.click('.royal-bottom [data-destination=more]')
 a.click('#nav details:has([data-page=account]) summary')
 a.click('#nav [data-page=account]')
 expect(a.locator('#google')).to_be_visible()
 a.evaluate("page('gameReview')")
 a.fill('#reviewPGN','1. e4 e5 2. Nf3 *')
 a.select_option('#depth','8')
 a.click('#reviewStart')
 expect(a.locator('#reviewStatus')).to_contain_text('Review complete',timeout=45000)
 assert not errors,errors
 print('PASS live counts, championships, lobby, Google button and Stockfish review')
