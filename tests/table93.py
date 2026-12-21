"""Public replay, optional piece set, offline fallbacks and input targets."""
import os
from playwright.sync_api import expect, sync_playwright

url = os.getenv('BOARD_URL', 'http://127.0.0.1:8105/')
with sync_playwright() as p:
    if os.getenv('WEBKIT'):
        b = p.webkit.launch(executable_path=os.environ['WEBKIT'])
    else:
        b = p.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--no-sandbox'])
    a = b.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True,
                   has_touch=True, reduced_motion='reduce', service_workers='block')
    errors = []
    a.on('pageerror', lambda e: errors.append(str(e)))
    a.route('https://*.supabase.co/**', lambda r: r.abort())
    a.set_default_timeout(25000)
    a.goto(url)
    canvas, toggle = a.locator('#table93'), a.locator('#view93')
    expect(canvas).to_be_visible()
    expect(a.locator('#filmBoard90.mate90 svg[data-sculpt]')).to_have_count(31,timeout=14000)
    a.click('#motion90')
    expect(a.locator('#filmBoard90 [data-at=f7] svg')).to_have_attribute('data-sculpt','1')

    def capture():
        a.wait_for_function("""()=>table93.width>=table93.clientWidth &&
          table93.getContext('2d').getImageData(table93.width/2,table93.height/2,1,1).data[3]>200""")
        a.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))')
        return canvas.evaluate("c=>c.toDataURL()")

    initial = capture()
    canvas.press('ArrowLeft')
    assert initial != capture()
    a.mouse.move(180,220)
    a.mouse.down()
    a.mouse.move(300,220,steps=4)
    a.mouse.up()
    assert initial != capture()
    canvas.press('Home')
    assert initial == capture()
    a.tap('#view93')
    expect(canvas).to_be_hidden()
    expect(a.locator('#filmBoard90')).to_have_css('opacity','1')
    a.reload()
    expect(toggle).to_have_text('3D')
    a.tap('#view93')
    expect(canvas).to_be_visible()
    for w,h in [(320,568),(844,390),(768,1024),(1440,900),(390,844)]:
        a.set_viewport_size(dict(width=w,height=h))
        a.wait_for_function("""()=>Math.abs(table93.width/table93.height-
            table93.clientWidth/table93.clientHeight)<.01 && table93.width>=table93.clientWidth""")
        capture()
        rect = canvas.bounding_box()
        assert rect['x']>=-1 and rect['x']+rect['width']<=w+1,(w,rect)
    print('PASS mobile and desktop replay, 2D persistence, rotation, reset and checkmate')
    a.route('**/sculpt93.webp',lambda r:r.abort())
    a.reload()
    a.wait_for_load_state('networkidle')
    expect(canvas).to_be_hidden()
    expect(toggle).to_be_hidden()
    expect(a.locator('#filmBoard90')).to_have_css('opacity','1')
    expect(a.locator('#filmBoard90 svg').first).to_be_visible()
    a.click('#explore90')
    expect(a.locator('#home')).to_be_visible()
    expect(a.locator('#puzzle78>span')).to_have_count(64)
    a.evaluate("page('settings')")
    a.select_option('#pieceChoice','sculpt93')
    a.wait_for_load_state('networkidle')
    expect(a.locator('#appearancePreview .piece-custom svg g').first).to_be_visible()
    print('PASS unavailable atlas restores both diagrams and gameplay vectors')
    a.unroute('**/sculpt93.webp')
    a.evaluate("page('arena')")
    a.reload()
    expect(a.locator('#aboard')).to_be_visible()
    expect(a.locator('#pieceChoice')).to_have_value('sculpt93')
    a.wait_for_function("()=>document.body.classList.contains('sculptReady93')")
    figures=a.locator('#aboard .piece-custom svg[data-sculpt]')
    expect(figures).to_have_count(32)
    assert figures.evaluate_all("""xs=>new Set(xs.map(x=>getComputedStyle(x).backgroundPosition)).size===12
       && xs.every(x=>getComputedStyle(x).backgroundImage.includes('sculpt93.webp'))""")
    a.select_option('#amode','free')
    for sq in ['e2','e4']:
        a.tap('#aboard [data-square='+sq+']')
    expect(a.locator('#aboard [data-square=e4] svg[data-sculpt="5"]')).to_be_visible()
    a.evaluate("page('settings')")
    a.click('#appearanceReset')
    expect(a.locator('#pieceChoice')).to_have_value('vector')
    expect(a.locator('#appearancePreview .piece-custom svg').first).to_have_css('background-image','none')
    assert not errors, errors
    print('PASS 12 tile positions, touch move, saved preference and reset')
    b.close()
