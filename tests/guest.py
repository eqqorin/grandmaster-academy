"""Guest multiplayer checks using independent browser contexts."""
import os, time
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
url="https://eqqorin.github.io/grandmaster-academy/"
expect.set_options(timeout=24000)
with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path="/usr/bin/chromium",
        args=["--no-sandbox"]
        + (["--ignore-certificate-errors"] if os.getenv("TEST_PROXY") else []),
    )
    errors = []

    def client():
        a = b.new_page(viewport={"width": 390, "height": 844}, service_workers="block")
        a.set_default_timeout(24000)
        a.on("pageerror", lambda e: errors.append(str(e)))
        a.on(
            "console",
            lambda m: print(m.text[:150], flush=True) if m.type == "error" else None,
        )
        if os.getenv("LOCAL_GUEST"):
            def local(route):
                path = urlparse(route.request.url).path.removeprefix("/grandmaster-academy/")
                asset = Path(path or "index.html").resolve()
                assert Path.cwd() in asset.parents
                route.fulfill(path=asset)
            a.route(url+"**",local)
        return a

    a, c = client(), client()
    a.goto(url)
    a.select_option("#navChoice", "online")

    def ready(page):
        page.wait_for_selector(
            '#netState:has-text("Ready"),#netState:has-text("Invitation")'
        )

    ready(a)
    if os.getenv("CASUAL"):
        c.goto(url+"?play=guest")
        ready(c)
        for player in (a,c):
            player.select_option("#pace","1800+0")
            player.click("#casual")
    else:
        a.click("#invite")
        a.wait_for_selector("#shareUrl")
        link = a.input_value("#shareUrl")
        c.goto(link)
        ready(c)
        c.click("#join")
    for x in [c, a]:
        x.wait_for_selector('button:text-is("Resign")')
        assert x.evaluate("document.documentElement.scrollWidth") <= 390
    w, k = (a, c) if "White" in a.inner_text("#myName") else (c, a)
    print("Two clients connected", flush=True)

    def play(x, y, m):
        expect(x.locator("#gameStatus")).to_contain_text("Your move")
        for sq in [m[:2], m[2:]]:
            x.click('#liveBoard [data-square="' + sq + '"]')
        expect(
            y.locator('#liveBoard .last[data-square="' + m[2:] + '"]')
        ).to_have_count(1)
        print(m, y.inner_text("#netState"), flush=True)

    play(w, k, "f2f3")
    k.reload()
    k.select_option("#navChoice", "online")
    expect(k.locator("#liveMoves")).to_contain_text("f3")
    play(k, w, "e7e5")
    play(w, k, "g2g4")
    play(k, w, "d8h4")
    for x in [w, k]:
        expect(x.locator("#gameStatus")).to_contain_text("Checkmate")
    w.click('button:text-is("Offer rematch")')
    expect(w.locator("#gameStatus")).to_contain_text("Waiting for rematch")
    k.click('button:text-is("Back to lobby")')
    k.click('button:text-is("Accept rematch")')
    expect(w.locator("#myName")).to_contain_text("Black")
    k.click('button:text-is("Offer draw")')
    w.click('button:text-is("Accept draw")')
    expect(k.locator("#gameStatus")).to_contain_text("Agreement")
    k.click('button:text-is("Back to lobby")')
    k.locator('#gamesList button:has-text("Checkmate")').first.click()
    k.click('button:text-is("Review game")')
    assert "Qh4#" in k.input_value("#reviewPGN")
    assert not errors, errors
    print("Live invite, reconnect, checkmate, color swap, draw and review passed")

