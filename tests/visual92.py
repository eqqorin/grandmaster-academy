"""Responsive artwork, edge labels and hit targets. Uses public guest routes only."""
import os
from playwright.sync_api import sync_playwright, expect

base = os.getenv('BOARD_URL', 'http://127.0.0.1:8105/')
sizes = [(320, 568), (390, 844), (440, 956), (844, 390), (768, 1024),
         (1024, 768), (1200, 800), (1366, 768), (1920, 1080)]
with sync_playwright() as p:
    opts = {'args': ['--no-sandbox'], 'executable_path': os.getenv('CHROMIUM')}
    if os.getenv('TEST_PROXY'):
        opts.update(proxy={'server': os.environ['HTTPS_PROXY']},
                    args=['--no-sandbox', '--ignore-certificate-errors'])
    browser = (p.webkit.launch(executable_path=os.getenv('WEBKIT'))
               if os.getenv('WEBKIT') else p.chromium.launch(**opts))
    tab = browser.new_page(viewport=dict(width=390, height=844), has_touch=True,
                           is_mobile=True, service_workers='block', reduced_motion='reduce',
                           ignore_https_errors=bool(os.getenv('TEST_PROXY')))
    errors = []
    tab.on('pageerror', lambda e: errors.append(str(e)))
    if base.startswith('http://127.0.0.1'):
        tab.route('https://*.supabase.co/**', lambda r: r.abort())

    def fit(selector):
        for w, h in sizes:
            tab.set_viewport_size(dict(width=w, height=h))
            tab.evaluate("() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))")
            assert tab.locator(selector).first.evaluate("""el=>{
              const r=el.getBoundingClientRect();
              return r.width>0 && r.left>=-1 && r.right<=innerWidth+1 &&
                document.documentElement.scrollWidth<=innerWidth+1;
            }"""), (selector, w, h)

    def visit(name):
        tab.evaluate("key=>page(key)", name)
        expect(tab.locator('#'+name)).to_be_visible()

    def labels(selector, first):
        board = tab.locator(selector)
        expect(board.locator('.coord[data-number]')).to_have_count(15)
        expect(board.locator('.coord[data-number]').first).to_have_attribute('data-number',first[1])
        # WebKit can expose the flipped data attributes before the glyphs repaint.
        tab.evaluate("() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))")
        assert board.evaluate("""(b,first)=>{
            const labels=[...b.querySelectorAll('.coord[data-number]')];
            const visible = pseudo=>labels.filter(el=>
              /^"[a-h1-8]"$/.test(getComputedStyle(el,pseudo).content));
            return labels.every(el=>getComputedStyle(el).fontSize==='0px'
                && getComputedStyle(el).pointerEvents==='none') &&
              visible('::before').length===8 && visible('::after').length===8 &&
              labels[0].dataset.number===first[1] && labels[7].dataset.letter===first[0];
        }""", first), (selector, first)

    tab.set_default_timeout(20000)
    tab.goto(base, timeout=60000)
    expect(tab.locator('#filmBoard90 > div')).to_have_count(64)
    tab.evaluate("document.fonts.ready.then(()=>true)")
    for _ in range(2):
        fit('#filmBoard90')
        assert tab.locator('.hero86').evaluate("""el=>
          getComputedStyle(el,'::before').backgroundImage.includes('twilight92.webp') &&
          getComputedStyle(el,'::before').pointerEvents==='none'""")
        tab.click('#theme90')
    print('PASS phone, landscape, tablet and desktop in both landing themes')
    tab.click('#explore90')
    expect(tab.locator('#home')).to_be_visible()
    expect(tab.locator("#puzzle78 > span")).to_have_count(64, timeout=30000)
    expect(tab.locator('.royal-bottom svg[aria-hidden=true]')).to_have_count(5)
    for key, selector, asset in [('home','.quickEntry79','knight'), ('paths','#syllabus>article','study'),
                                 ('coach','#plan84','study'), ('rush','.rushHead88','knight')]:
        visit(key)
        fit(selector)
        assert tab.locator(selector).first.evaluate("""(el,name)=>
            getComputedStyle(el).backgroundImage.includes(name+'92.webp')""", asset), key
    assert tab.evaluate("""()=>Promise.all(['twilight','knight','study'].map(async key=>{
        const image = new Image();
        image.src = 'assets/'+key+'92.webp';
        await image.decode();
        return image.naturalWidth>=800;
    })).then(values=>values.every(Boolean))""")
    print('PASS artwork decodes and all four panels fit at nine screen sizes')
    visit('arena')
    tab.set_viewport_size(dict(width=390, height=844))
    labels('#aboard','a8')
    tab.click('#aflip')
    labels('#aboard','h1')
    tab.select_option('#amode','free')
    for sq in ['e2','e4']:
        tab.tap('#aboard [data-square='+sq+']')
    expect(tab.locator('#ahistory')).to_contain_text('e4')
    visit('settings')
    tab.select_option('#coordChoice','off')
    expect(tab.locator('#appearancePreview .coord').first).to_be_hidden()
    tab.select_option('#coordChoice','on')
    expect(tab.locator('#appearancePreview .coord').first).to_be_visible()
    tab.check('#eco84')
    visit('home')
    expect(tab.locator('.quickEntry79')).to_have_css('background-image','none')
    assert not errors, errors
    print('PASS edge labels, flip, touch move, coordinate preference and low power')
    browser.close()
