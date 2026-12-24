"""Exercise desktop and touch input on the real public and member boards."""
import os, re, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright, expect
from member_fixture import member_open

class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    for mobile in [False,True]:
        a=browser.new_page(viewport=dict(width=390,height=844) if mobile else dict(width=1366,height=900),
            has_touch=mobile,is_mobile=mobile,service_workers='block',reduced_motion='reduce')
        a.set_default_timeout(6000)
        a.route('https://*.supabase.co/**',lambda r:r.abort())
        a.on('pageerror',lambda e:print('page error',e))
        def hit(s):
            if mobile: a.tap(s)
            else: a.click(s)
        a.goto(url)
        hit('#tryMate')
        hit('#mateBoard [data-at=h5] button')
        expect(a.locator('#mateBoard .legal')).to_have_count(13)
        hit('#mateBoard [data-at=f7] button')
        expect(a.locator('#mateBoard')).to_have_attribute('data-trace','31-13')
        member_open(a,url)
        a.wait_for_function("typeof window.page==='function'")
        a.evaluate("page('arena')")
        board=a.locator('#aboard')
        sq=lambda s:f'#aboard [data-square={s}]'
        hit(sq('e2'))
        expect(board.locator('.legal')).to_have_count(2)
        hit(sq('e4'))
        expect(board).to_have_attribute('data-trace','52-36')
        expect(board.locator('.last')).to_have_count(2)
        assert board.evaluate("b=>getComputedStyle(b,'::after').clipPath.startsWith('polygon')")
        if mobile: hit('[data-draw-for=aboard]')
        board.scroll_into_view_if_needed()
        def center(square):
            r=a.locator(sq(square)).bounding_box()
            return dict(x=r['x']+r['width']/2,y=r['y']+r['height']/2)
        start,end=center('d7'),center('d5')
        if mobile:
            cdp=a.context.new_cdp_session(a)
            for event,touches in [('touchStart',[start]),('touchMove',[end]),('touchEnd',[])]:
                cdp.send('Input.dispatchTouchEvent',dict(type=event,touchPoints=touches))
        else:
            a.mouse.move(**start)
            a.mouse.down(button='right')
            a.mouse.move(**end,steps=5)
            a.mouse.up(button='right')
        expect(board).to_have_attribute('data-sketch','11-27')
        expect(board).to_have_attribute('data-trace','52-36')
        hit(sq('d7'))
        hit(sq('d5'))
        hit(sq('e4'))
        expect(a.locator(sq('d5'))).to_have_class(re.compile(r'\blegal\b'))
        assert a.locator(sq('d5')).evaluate("b=>parseFloat(getComputedStyle(b,'::after').borderWidth)>=3")
        hit(sq('d5'))
        expect(board).to_have_attribute('data-trace','36-27')
        hit('#aflip')
        expect(board).to_have_attribute('data-trace','27-36')
        hit('#aundo')
        expect(board).to_have_attribute('data-trace','52-36')
        print('PASS', 'touch' if mobile else 'mouse')
        a.close()
    browser.close()
server.shutdown()
