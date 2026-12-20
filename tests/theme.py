import os
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=["--no-sandbox"])
    a=b.new_page(service_workers="block")
    a.route("https://*.supabase.co/**",lambda r:r.abort())
    a.set_default_timeout(4000)
    member_open(a,"http://127.0.0.1:8105/")
    a.click("#dashboard62 [data-go=online]")
    for width in (320,390,440,768,1280):
        a.set_viewport_size(dict(width=width,height=844))
        assert a.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
        expect(a.locator("#autoWarm")).to_have_count(0)
        assert a.evaluate("""()=>['.matchStart','#casual','#invite','#pace','#instantAI','#roomCode'].every(s=>getComputedStyle(document.querySelector(s)).backgroundImage==='none')""")
        assert a.evaluate("getComputedStyle(document.querySelector('#casual')).backgroundColor===getComputedStyle(document.querySelector('#reviewStart')).backgroundColor")
        expect(a.locator('#rated')).to_be_hidden()
        for key in ['casual','loginOnline','instantAI','invite']:
            assert a.locator('#'+key).bounding_box()['height']>=44
    a.click('#instantAI')
    expect(a.locator('#arena')).to_be_visible()
    print('PASS Play layout, colors and standalone Stockfish')
