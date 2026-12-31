"""Local browser smoke test for Study Room with no external traffic."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def verify(browser, url, width, height):
    page = browser.new_page(viewport={"width": width, "height": height},
                            is_mobile=width < 600, has_touch=width < 600,
                            service_workers="block")
    errors, requests = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: requests.append(r.url))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url)
               else route.abort())
    page.goto(url + "study-room/#engine", wait_until="domcontentloaded")
    page.wait_for_selector("#engine-board [data-square]")
    assert page.locator("#engine-board [data-square]").count() == 64
    page.select_option("#engine-level", "800")
    page.select_option("#engine-side", "b")
    page.locator("#engine-stats").filter(has_text="Opening book").wait_for()
    assert page.locator("#engine-moves").inner_text().startswith("1. ")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    for level in ["1500", "2300", ""]:
        page.select_option("#engine-level", level)
    # Exercise actual module worker, including a non-book root with a forced tactic.
    result = page.evaluate("""async () => {
        const engine = await import('/src/engine/engineAdapter.js');
        await engine.init();
        const r = await engine.analyzePosition('2q3k1/8/8/3N4/8/8/6PP/6K1 w - - 0 1',
          {depth:4, movetime:0});
        const limited = await engine.getMoveForRating(
          '2q3k1/8/8/3N4/8/8/6PP/6K1 w - - 0 1', 800, {useBook:false,seed:1,movetime:0});
        engine.terminate();
        return [r,limited];
    }""")
    assert result[0]["bestMove"] == "d5e7" and result[0]["nnue"], result
    assert result[1]["depth"] == 1 and result[1]["bestMove"], result
    page.select_option("#engine-pick", "stockfish")
    assert page.locator("#engine-level").is_hidden()
    page.select_option("#engine-pick", (ROOT / "engine-core/weights/engine-id").read_text().strip())
    assert page.locator("#engine-level").is_visible()
    assert not any(".nnue" in req or "starter.bin" in req for req in requests)
    assert not errors, errors
    print(width, height, "book, skill, NNUE, engine switch and layout passed")
    page.close()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=ROOT)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as playwright:
            chromium = playwright.chromium.launch(executable_path=environ.get("CHROMIUM_PATH"), args=["--disable-gpu"])
            for viewport in [(390, 844), (1440, 900)]:
                verify(chromium, f"http://127.0.0.1:{server.server_port}/", *viewport)
            chromium.close()
        server.shutdown()
