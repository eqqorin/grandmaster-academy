"""Check every destination in a member session with external services blocked."""
import os
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    a=b.new_page(service_workers='block')
    a.route('https://*.supabase.co/**',lambda r:r.abort())
    errors=[]
    a.on('pageerror',lambda e:errors.append(str(e)))
    member_open(a,'http://127.0.0.1:8105/')
    targets=a.locator('#nav button').evaluate_all('items=>items.map(i=>i.dataset.page)')
    assert len(targets)==30
    targets += ["catalog","explorer","book","variants","ghost","rescueGame","course","road","creator","vision","chessDNA","retryGames"]
    for t in targets:
        a.evaluate('t=>page(t)',t)
        a.wait_for_timeout(85)
        assert a.locator('#'+t).is_visible(),t
        for width in [320,390,768,1024,1366]:
            a.set_viewport_size(dict(width=width,height=844))
            size=a.evaluate('document.documentElement.scrollWidth')
            if size>width: errors.append((t,width,size))
    assert not errors,errors
    print('PASS',len(targets),'destinations at five viewport widths')
