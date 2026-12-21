"""Check the public layout itself, including unused space outside the clipped page."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = os.getenv('BOARD_URL', 'http://127.0.0.1:8105/')
sizes = [(1230, 1260), (1920, 1080), (1440, 900), (1366, 768), (1094, 900),
         (1061, 768), (1060, 768), (844, 390), (768, 1024), (731, 720),
         (730, 720), (440, 956), (390, 844), (375, 667), (320, 568)]

with sync_playwright() as p:
    browser = (p.webkit.launch(executable_path=os.environ['WEBKIT']) if os.getenv('WEBKIT')
               else p.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--no-sandbox']))
    tab = browser.new_page(viewport=dict(width=1230, height=1260), has_touch=True,
                           reduced_motion='reduce', service_workers='block')
    tab.route('https://*.supabase.co/**', lambda r: r.abort())
    tab.goto(url)
    expect(tab.locator('#landing86')).to_be_visible()
    tab.evaluate('document.fonts.ready.then(()=>true)')

    def resize(w, h):
        tab.set_viewport_size(dict(width=w, height=h))
        tab.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))')

    for w, h in sizes:
        resize(w, h)
        layout = tab.evaluate("""()=>{
          const rect = s => document.querySelector(s).getBoundingClientRect();
          const page = rect('#landing86'), hero = rect('.hero86');
          const header = rect('#bar90'), viewport = document.documentElement.clientWidth;
          const lines = s => {
            const e = document.querySelector(s);
            return Math.round(e.getBoundingClientRect().height/parseFloat(getComputedStyle(e).lineHeight));
          };
          return {viewport, left:page.left, width:page.width,
            offset:hero.left+hero.right-viewport, header:header.width, hero:hero.width,
            title:lines('.hero86 h1'), signIn:lines('#login86 span'),
            links:[...document.querySelectorAll('.links86 span')].map(e=>lines('[data-t="'+e.dataset.t+'"]'))};
        }""")
        assert abs(layout['left']) < 1 and abs(layout['width']-layout['viewport']) < 1, (w, layout)
        assert abs(layout['offset']) < 1 and abs(layout['header']-layout['hero']) < 1, (w, layout)
        assert layout['title'] == 2 and layout['signIn'] == 1, (w, layout)
        assert layout['links'] == ([1]*3 if w > 1060 else [0]*3), (w, layout)
    print('PASS full-width landing page, centered content, two-line headline and intact labels at', len(sizes), 'sizes')

    locales = list(json.loads(Path('languages90.json').read_text()))
    for code in locales:
        tab.locator('#language90').click()
        tab.locator(f'#languageList90 [data-locale="{code}"]').click()
        expect(tab.locator('html')).to_have_attribute('lang', code)
        for w in (320, 375, 440, 1061, 1230):
            resize(w, 844)
            assert tab.locator('#bar90').evaluate("""bar => {
              const r = bar.getBoundingClientRect();
              return bar.scrollWidth <= bar.clientWidth+1 &&
                [...bar.querySelectorAll('.word86, .links86 button, .options90 button')].every(e=>{
                  const b=e.getBoundingClientRect();
                  return !b.width || b.left>=r.left-1 && b.right<=r.right+1 && e.scrollWidth<=e.clientWidth+1;
                });
            }"""), (w, code)
    print('PASS header controls fit for', len(locales), 'additional languages at five widths')
    browser.close()
