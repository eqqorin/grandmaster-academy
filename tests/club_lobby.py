"""Exercise the public lobby without joining production queues."""
from playwright.sync_api import sync_playwright

origin = 'http://127.0.0.1:8111/'
with sync_playwright() as playwright:
    for engine in (playwright.chromium, playwright.webkit):
        browser = engine.launch()
        page = browser.new_page(service_workers='block')
        page.set_default_timeout(5000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.route('**/*', lambda route: route.continue_()
                   if route.request.url.startswith(origin) else route.abort())
        page.route_web_socket('**/*', lambda ws: None)
        page.goto(origin)
        for width, height in [(1440, 900), (390, 844), (320, 568), (768, 1024), (844, 390)]:
            page.set_viewport_size(dict(width=width, height=height))
            page.screenshot(path=f'club-{engine.name}-{width}.png', full_page=True)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), width
            assert page.locator('[data-time]:visible').count() == 3
            assert page.locator('#board').is_visible()
            assert page.locator('#start').get_attribute('data-time') == '10+0'
        page.set_viewport_size(dict(width=390, height=844))
        page.click('#puzzle')
        assert page.is_hidden('#clocks') and page.is_visible('#hint')
        page.click('#lobby')
        assert page.is_visible('#clocks')
        page.click('.study-links [data-review]')
        assert page.is_visible('#review')
        assert not errors, errors


        # Isolate the member clock rack using the real clock data and renderer.
        from pathlib import Path
        page = browser.new_page(viewport=dict(width=1440, height=900))
        page.set_content("""<body class="gm-member-home"><div id="home">
            <div id="dashboard62"><div class="playStage184">
            <div class="clockRack269" style="width:450px">
            <div id="times232"></div><button id="expand232">All times</button>
            </div></div></div></div></body>""")
        page.add_style_tag(path='workspace269.css')
        clocks = Path('clocks.js').read_text().split('export function setupClocks')[0]
        clocks = clocks.replace('export { groups as clockGroups };', 'const clockGroups = groups;')
        dashboard = Path('dashboard.js').read_text()
        render = dashboard[dashboard.index('const presets = []'):dashboard.index('function setClock(')]
        page.evaluate('() => {' + clocks.replace('export function', 'function') +
                      'const times = el("times232"), expand = el("expand232");' + render + '}')
        for width in (1440, 1024):
            page.set_viewport_size(dict(width=width, height=900))
            buttons = page.locator('#times232 button:visible')
            assert buttons.count() == 9, buttons.all_text_contents()
            page.click('#expand232')
            assert buttons.count() == 25, buttons.all_text_contents()
            page.click('#expand232')
        browser.close()
