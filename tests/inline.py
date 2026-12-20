"""Tap through real Stockfish lines and open local studies in a fresh guest browser."""
import os
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright, expect

base = os.getenv("REVIEW_URL", "http://127.0.0.1:8105/")
sample = "1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qd1 Bb4 5. Qh5 a6 6. Qxf7# 1-0"
errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"), args=["--no-sandbox"])
    a = browser.new_page(viewport={"width": 440, "height": 956}, is_mobile=True,
                         has_touch=True, service_workers="block")
    a.route("https://*.supabase.co/**", lambda r: r.abort())
    a.on("pageerror", lambda e: errors.append(str(e)))
    a.set_default_timeout(10000)
    member_open(a,base + "?go=gameReview", timeout=60000)
    a.evaluate('window.addEventListener("review66", e => window.checked71=e.detail)')
    a.fill("#reviewPGN", sample)
    a.select_option("#depth", "8")
    a.tap("#reviewStart")
    expect(a.locator("#reviewStatus")).to_contain_text("Review complete", timeout=45000)
    def photo(name):
        if os.getenv("SHOTS"):
            a.wait_for_timeout(250)
            a.screenshot(path="/tmp/Academy-" + name + ".png")

    def board_matches(i, k):
        assert a.evaluate("""async ([i,k])=>{
          const {Chess}=await import("./assets/chess.mjs");
          const row=checked71[i], g=new Chess(row.fen);
          if(k === -1) g.move(row.played);
          else if(k >= 0) for (const m of row.line.slice(0,k+1)) g.move(m);
          const cells = [...document.querySelectorAll("#reviewBoard .sq")];
          return cells.length===64 && cells.every(s=>{
            const piece=g.get(s.dataset.square);
            return (piece ? piece.color+piece.type : undefined)===s.dataset.piece;
          });
        }""", [i, k]), (i,k)

    a.tap("#first71")
    board_matches(0,-2)
    expect(a.locator("#first71")).to_be_disabled()
    a.tap("#reviewNext")
    board_matches(0,-1)
    a.tap("#reviewPrev")
    board_matches(0,-2)
    a.tap("#last71")
    board_matches(10,-1)
    expect(a.locator("#last71")).to_be_disabled()
    a.tap("#filters71")
    expect(a.locator("#reviewSummary")).to_be_hidden()
    a.tap("#filters71")
    a.tap("[data-filter=Blunder]")
    board_matches(5,-1)
    photo("Review")
    a.tap("#eval71")
    expect(a.locator("#meter70")).to_be_visible()
    a.tap("#eval71")
    expect(a.locator("#meter70")).to_be_hidden()
    moves = a.locator('#reviewRows [data-line="5"]')
    assert moves.count() >= 3
    moves.nth(1).tap()
    expect(a.locator("#reviewPosition")).to_contain_text("Engine line")
    expect(a.locator("#score70")).to_have_text("—")
    board_matches(5,1)
    a.tap("#reviewNext")
    board_matches(5,2)
    a.tap("#flip70")
    board_matches(5,2)
    expect(a.locator("#reviewBoard .file71").first).to_have_text("h")
    expect(a.locator("#reviewBoard .rank71").first).to_have_text("1")
    a.tap("#reviewPrev")
    board_matches(5,1)
    a.tap("#played70")
    board_matches(5,-1)
    a.tap('[data-filter=All]')
    all_steps = a.locator("#reviewRows .pv71")
    for step in all_steps.all():
        step.tap()
        board_matches(int(step.get_attribute("data-line")), int(step.get_attribute("data-at")))
        expect(step).to_have_attribute("aria-current", "step")
    print("PASS board positions for", all_steps.count(), "engine steps, flip, filters, meter and replay", flush=True)
    a.tap("#fromReview71")
    expect(a.locator("#studyTitle")).to_have_value("My game review")
    assert "Qxf7#" in a.input_value("#studyPGN")
    a.tap("#createStudy button")
    expect(a.locator("#readerTitle")).to_have_text("My game review")
    a.tap("#readerLibrary")
    a.tap('[data-shelf="mine"]')
    expect(a.locator("#studyShelf .title71")).to_have_count(1)
    a.tap('[data-shelf="picks"]')
    expect(a.locator("#studyShelf .title71")).to_have_count(3)
    expect(a.locator("#compact71")).to_have_attribute("aria-pressed","true")
    a.tap("#compact71")
    a.locator(".more71").first.tap()
    expect(a.locator("#studyShelf article").first.locator(".chapter71")).to_have_count(5)
    a.locator(".chapter71").nth(1).tap()
    expect(a.locator("#readerChapter option:checked")).to_have_text("Attack two targets")
    a.tap("#readerLibrary")
    a.tap('[data-shelf="topics"]')
    a.locator(".topic71").filter(has_text="Opening").tap()
    expect(a.locator("#studyCount71")).to_contain_text("41 free studies")
    a.tap("#moreStudies71")
    expect(a.locator("#studyShelf .title71")).to_have_count(24)
    a.select_option("#sortStudy71","az")
    a.fill("#findStudy71","italian")
    assert a.locator(".title71").count() > 0
    a.locator(".star71").first.tap()
    title=a.locator(".title71").first.inner_text()
    a.locator(".chapter71").first.tap()
    expect(a.locator("#readerTitle")).to_have_text(title)
    a.tap("#readerLibrary")
    a.tap("#compact71")
    expect(a.locator(".chapter71")).to_have_count(0)
    member_open(a,base+"?go=study")
    a.tap('[data-shelf="saved"]')
    expect(a.locator(".title71")).to_have_text(title)
    expect(a.locator("#compact71")).to_have_attribute("aria-pressed","true")
    a.tap("#compact71")
    a.tap('[data-shelf="all"]')
    assert a.evaluate("new Set(lessons.map(l=>l.id)).size===40")
    print("PASS PGN transfer, master chapters, topics, load more, saved opening and view persistence", flush=True)
    for width in (320,375,390,440):
        a.set_viewport_size({"width": width, "height": 956})
        assert a.evaluate("document.documentElement.scrollWidth<=innerWidth && document.querySelector('.tabs71').scrollWidth<=document.querySelector('.tabs71').clientWidth"), width
    a.evaluate("window.scrollTo(0,0)")
    photo("Studies")
    a.tap("#drawer71")
    expect(a.locator("#tools62")).to_be_visible()
    assert a.evaluate("getComputedStyle(nav).gridTemplateColumns.split(' ').length===1")
    expect(a.locator('#nav details:not([open])')).to_have_count(8)
    photo("Menu")
    a.touchscreen.tap(435,450)
    expect(a.locator("#tools62")).to_be_hidden()
    a.tap("#drawer71")
    a.tap('#nav details:has([data-page="gameReview"]) summary')
    a.tap('#nav [data-page="gameReview"]')
    expect(a.locator("#gameReview")).to_be_visible()
    expect(a.locator("#tools62")).to_be_hidden()
    a.tap("#drawer71")
    a.tap('#nav details:has([data-page="study"]) summary')
    a.tap('#nav [data-page="study"]')
    finished = a.evaluate("""()=>{
      findStudy71.value = "Opening academy";
      findStudy71.dispatchEvent(new Event("input"));
      while (!moreStudies71.hidden) moreStudies71.click();
      let solved = 0;
      for (const {name, line} of lessons) {
        const title = [...studyShelf.querySelectorAll(".title71")].find(n=>n.innerText===name);
        title.closest("article").querySelector(".chapter71").click();
        if (readerTitle.innerText!==name || readerBoard.children.length!==64) throw Error(name);
        const u = line.at(-1);
        for (const sq of [u.slice(0,2),u.slice(2,4)])
          readerBoard.querySelector('[data-square="'+sq+'"]').click();
        if (!readerStatus.textContent.includes("Correct")) throw Error(name + " " + readerStatus.textContent);
        solved++;
        readerLibrary.click();
      }
      return solved;
    }""")
    assert finished == 40
    print("PASS all 40 opening recall positions and solutions", flush=True)
    assert not errors,errors
    print("PASS study tabs across phone widths, menu, backdrop and review navigation", flush=True)
    browser.close()
