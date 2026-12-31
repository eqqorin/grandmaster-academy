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


        # Check the shared template at every published URL without contacting production.
        from xml.etree import ElementTree
        from urllib.parse import urlparse
        paths = [urlparse(node.text).path for node in ElementTree.parse('sitemap.xml').iterfind('.//{*}loc')]
        assert len(paths) >= 59
        for path in paths:
            if path == '/':
                continue
            response = page.goto(origin + path.lstrip('/'), wait_until='domcontentloaded')
            assert response.ok, path
            directory = page.locator('header .headerrow #nav')
            if directory.count():
                assert directory.locator('.learnFirst349').count() == 1, path
                assert directory.locator(':scope > a').all_text_contents()[:3] == ['Play','Puzzles','Game Review'], path
            for width in (390,1440):
                page.set_viewport_size(dict(width=width,height=850))
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 2'), (path,width)
        print('PASS public sitemap',len(paths),engine.name,flush=True)
        page.goto(origin+'lessons/castle/')
        page.goto(origin+'about/')
        assert page.locator('.learnFirst349').get_attribute('href') == '/lessons/castle/'
        page.goto(origin)
        page.wait_for_function("document.getElementById('learnFirst349').getAttribute('href')==='/lessons/castle/'")
        print('PASS return to last lesson',engine.name,flush=True)

        browser.close()
