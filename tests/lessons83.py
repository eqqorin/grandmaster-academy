"""Learn in Chromium with a local member fixture. Run all study lines via the real board."""
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
import os
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=['--no-sandbox'])
    a=b.new_page(viewport=dict(width=390,height=844),service_workers='block')
    a.route('https://*.supabase.co/**',lambda r:r.abort())
    a.set_default_timeout(7000)
    errors=[]
    a.on('pageerror',lambda e:errors.append(str(e)))
    def shot(tag):
        if os.getenv("SHOTS"):a.screenshot(path='/tmp/learn83-'+tag+'.png')
    def fit(w):
        a.set_viewport_size(dict(width=w,height=870))
        assert a.evaluate("document.documentElement.scrollWidth<=innerWidth"),w
    member_open(a,"http://127.0.0.1:8105/")
    a.evaluate("""()=>{
      const s=JSON.parse(localStorage.getItem("gm-study")||"{}");
      s.wins={unit0:"2026-12-01",unit1:"2026-12-10",unit14:"2026-12-11"};
      localStorage.setItem("gm-study",JSON.stringify(s));
    }""")
    member_reload(a)
    a.evaluate("page('paths')")
    expect(a.locator('#syllabus article p')).to_have_text('3 of 40 lessons mastered')
    expect(a.locator('#syllabus article button')).to_contain_text("Meet a mating threat")
    expect(a.locator('#syllabus .exam83')).to_be_disabled()
    for w in [320,390,768,1280]:
        fit(w);shot('start'+str(w))
    fit(390)
    a.click('.topics83 summary:has-text("Checkmate with rooks")')
    shot('mates')
    a.click('[data-unit="18"]')
    expect(a.locator('#level')).to_contain_text('Beginner')
    shot('ladder')
    a.click('#tip')
    expect(a.locator('#outcome')).to_contain_text('Rb6+')
    def move(uci):
        for sq in [uci[:2],uci[2:4]]:a.click('#studyBoard [data-square='+sq+']')
    for m in ['b1b6','a5a7','b6b8']:move(m)
    expect(a.locator('#outcome')).to_contain_text('Solved with help')
    a.click('#again')
    for m in ['b1b6','a5a7','b6b8']:move(m)
    expect(a.locator('#outcome')).to_contain_text('Checkmate')
    a.click('#continue')
    expect(a.locator('#topic')).to_have_text('Rook and queen')
    a.click('#lessonIndex83')
    a.click('[data-tier=Advanced]')
    expect(a.locator('#syllabus .levels83 button[aria-pressed=true]')).to_contain_text("1 / 14")
    a.click('.topics83 summary:has-text("Final tests")')
    shot('advanced')
    a.click('[data-unit="39"]')
    expect(a.locator('#topic')).to_contain_text('Final test')
    assert 'Qf4' not in a.inner_text('#idea')
    a.click('#lessonIndex83')
    print("PASS prior credit, ladder, hints, automatic replies, next lesson and responsive layout")
    result=a.evaluate("""async()=>{
      const {courses,sections,examPositions}=await import('./courses.js?v=83');
      const {Chess}=await import('./assets/chess.mjs');
      const pool=await (await fetch('./assets/problems.json')).json();
      const click=sel=>{const b=document.querySelector(sel);if(!b || b.disabled)throw Error(sel);b.click()};
      const check=(ok,msg)=>{if(!ok)throw Error(msg)};
      for(const {tier,groups} of sections){
        for(const id of groups.flatMap(g=>g[1])){
          page('paths');click('[data-tier='+tier+']');click('[data-unit="'+id+'"]');
          const [,name,,fen,line]=courses[id], g=new Chess(fen||undefined);
          check(document.querySelector('#topic').textContent===name,name);
          line.split(' ').forEach((san,i)=>{
            const m=g.move(san);
            if(i%2)return;
            for(const sq of [m.from,m.to])click('#studyBoard [data-square='+sq+']');
            if(m.promotion){
              const choice=Array.from(document.querySelectorAll('#promote button')).find(b=>b.textContent===san);
              check(choice,san);choice.click();
            }
          });
          check(document.querySelector('#outcome').textContent.includes('Clean solve'),name);
          check(document.querySelector('#scoreSheet').textContent===g.history().join("  "),name);
        }
        page('paths');check(!document.querySelector('.exam83').disabled,tier);click('.exam83');
        check(document.querySelector('#topic').textContent.includes('Practical exam'),tier);
        for(const [id,fen,moves] of examPositions(pool,tier)){
          const g=new Chess(fen);
          for(const [i,uci] of moves.entries()){
            const m=g.move(uci);
            if(i%2)continue;
            for(const sq of [m.from,m.to])click('#studyBoard [data-square='+sq+']');
            if(m.promotion)Array.from(document.querySelectorAll('#promote button')).find(b=>b.textContent===m.san).click();
          }
          check(document.querySelector('#outcome').textContent.includes('Clean solve'),id);
          click('#continue');
        }
        check(!document.querySelector('#paths').classList.contains('hidden'),tier);
      }
      return JSON.parse(localStorage.getItem('gm-study')).wins;
    }""")
    assert result["unit14"]=="2026-12-11" and len([k for k in result if k.startswith('unit')])==40
    member_reload(a);a.evaluate("page('paths')")
    expect(a.locator('#syllabus article p')).to_have_text('40 of 40 lessons mastered')
    assert not errors,errors
    print("PASS all 40 interactive lines, 90 exam positions played in three levels, promotions and persistence")
    b.close()
