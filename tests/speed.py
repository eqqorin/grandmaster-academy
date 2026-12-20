"""Run on localhost:8105. Delay the UCI handshake without inventing engine data."""
import os
from collections import Counter
from urllib.parse import urlsplit
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright, expect

sample = "1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qd1 Bb4 5. Qh5 a6 6. Qxf7# 1-0"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.getenv("CHROMIUM"), args=["--no-sandbox"])
    a = b.new_page(viewport=dict(width=1366, height=768), service_workers="block")
    a.set_default_timeout(8000)
    a.route("https://*.supabase.co/**", lambda r: r.abort())
    errors, requests = [], Counter()
    a.on("pageerror", lambda e: errors.append(str(e)))
    a.on("request", lambda req: requests.update([urlsplit(req.url).path]))
    a.add_init_script("""
        window.gate = {hold:true, starts:0, finished:0};
        const NativeWorker = Worker;
        window.Worker = class extends NativeWorker {
          postMessage(msg, ...args) {
            if (msg === 'uci') {
              gate.starts++;
              if (gate.hold) {
                gate.release = () => super.postMessage(msg, ...args);
                return;
              }
            }
            return super.postMessage(msg, ...args);
          }
        };
        addEventListener("review66", () => gate.finished++);
    """)
    member_open(a,"http://127.0.0.1:8105/")
    expect(a.locator("#peek67 > *")).to_have_count(64)
    assert requests["/assets/problems.json"] == 1
    assert not any("Glossy" in k or "stockfish" in k for k in requests)
    for width in (1366, 390):
        a.set_viewport_size(dict(width=width, height=844))
        for label in ("Game review", "Puzzle Rush", "Royal Sprint"):
            assert not a.get_by_role("button", name=label, exact=True).count(), label
        expect(a.locator("#dashboard62 .deck78 > *")).to_have_count(4)
        expect(a.locator("#dashboard62 #start78")).to_have_count(1)
    a.evaluate("page('catalog')")
    a.click("#catload")
    expect(a.locator("#catstatus")).to_contain_text("3865 matching lines")
    a.click("#catload")
    a.evaluate("page('explorer')")
    expect(a.locator("#board66 .sq")).to_have_count(64)
    assert all(requests["/assets/"+c+".tsv"] == 1 for c in "abcde")
    a.evaluate("page('settings')")
    a.select_option("#pieceChoice", "royal3d")
    expect(a.locator("#appearancePreview canvas")).to_have_count(32)
    assert sum(v for k,v in requests.items() if "Glossy" in k)==1
    a.select_option("#pieceChoice", "vector")
    print("PASS uncluttered Home, shared puzzle and opening datasets, on-demand 3D pieces")

    def start():
        a.evaluate("pgn => window.academyReview(pgn, 'w')", sample)
        expect(a.locator("#reviewBoard .sq")).to_have_count(64)
        expect(a.locator(".moveButton70")).to_have_count(11)
    start()
    assert a.input_value("#depth") == "8"
    assert a.evaluate("gate.starts===1 && gate.finished===0")
    expect(a.locator(".moveButton70[data-grade]")).to_have_count(0)
    expect(a.locator("#reviewAlternative")).to_be_disabled()
    expect(a.locator("#score70")).to_have_text("—")
    expect(a.locator("#trainSummary")).to_be_hidden()
    a.click("#last71")
    expect(a.locator("#reviewPosition")).to_contain_text("6. Qxf7#")
    a.click("#reviewStop")
    expect(a.locator("#reviewStatus")).to_contain_text("Review stopped")
    expect(a.locator("#reason70")).to_contain_text("No evaluation")
    start()
    a.click('[data-ply="6"]')
    a.click("#flip70")
    a.evaluate("gate.release()")
    expect(a.locator("#reviewStatus")).to_contain_text("Review complete", timeout=45000)
    expect(a.locator("#reviewPosition")).to_contain_text("4. Qd1??")
    expect(a.locator("#reviewBoard .sq").first).to_have_attribute("data-square", "h1")
    expect(a.locator(".moveButton70[data-grade]")).to_have_count(11)
    expect(a.locator("#reviewAlternative")).to_be_enabled()
    assert a.evaluate("gate.finished===1 && gate.starts===2")
    start()
    assert a.evaluate("gate.finished===1 && gate.starts===2")
    a.click("#edit70")
    a.select_option("#depth", "12")
    a.click("#reviewStart")
    expect(a.locator("#reviewStatus")).to_contain_text("Depth 12")
    a.evaluate("window.dispatchEvent(new Event('liveStart'))")
    expect(a.locator("#reviewStatus")).to_contain_text("Review stopped")
    assert a.evaluate("gate.finished===1 && gate.starts===3")
    assert not errors, errors
    print("PASS immediate replay, no premature grades, stop, retry, preserved selection, reuse and live interruption")
