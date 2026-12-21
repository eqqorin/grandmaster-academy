"""Exercise the public interface in isolation. Use local fixtures for account tests."""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from member_fixture import member_open
base='http://127.0.0.1:8105/'
packs=json.loads(Path('languages90.json').read_text())
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=['--no-sandbox'])
    a=b.new_page(viewport=dict(width=390,height=844),has_touch=True,is_mobile=True,service_workers='block')
    errors=[]
    a.on('pageerror',lambda e: errors.append(str(e)))
    a.set_default_timeout(7000)
    a.route('https://*.supabase.co/**',lambda r:r.fulfill(json=dict(external=dict(google=True)),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}))
    for query in ['?utm_source=instagram&igsh=abc','?si=abc','?ttclid=abc','#home','?unrecognized_campaign=2']:
        a.goto(base+query)
        expect(a.locator('#landing86')).to_be_visible()
        expect(a.locator('#loginForm')).to_be_hidden()
        assert a.evaluate('typeof page==="undefined" && document.querySelector("#filmBoard90").getBoundingClientRect().top < document.querySelector("#landing86 h1").getBoundingClientRect().top')
    expect(a.locator('#motion90')).to_have_attribute('data-playing','true')
    expect(a.locator('#filmBoard90 [data-at=e5] svg')).to_have_count(1)
    a.click('#motion90')
    old=a.locator('#move90').text_content()
    a.wait_for_timeout(1500)
    expect(a.locator('#move90')).to_have_text(old)
    a.click('#motion90')
    expect(a.locator('#filmBoard90.mate90')).to_be_visible(timeout=10000)
    expect(a.locator('#filmBoard90>div>svg')).to_have_count(31)
    expect(a.locator('#move90')).to_contain_text('Checkmate')
    print('PASS social links, autoplay, pause, resume and mate')
    a.emulate_media(reduced_motion="reduce")
    a.click('#theme90')
    a.reload()
    expect(a.locator('body')).to_have_attribute('data-public-theme','light')
    expect(a.locator('#motion90')).to_have_attribute('data-playing','true')
    expect(a.locator('#filmBoard90.mate90')).to_be_visible(timeout=11000)
    expect(a.locator('#filmBoard90.mate90')).to_be_hidden(timeout=4500)
    expect(a.locator('#filmBoard90.mate90')).to_be_visible(timeout=11000)
    a.click('#motion90')
    expect(a.locator('#motion90')).to_have_attribute('data-playing','false')
    for i in range(4):
        a.locator('.pickRating90 button').nth(i).click()
        expect(a.locator('#choices90 .diagram86>div')).to_have_count(128)
        assert a.locator('#choices90 h3').first.get_attribute('data-t')==['op0','op2','op1','op21'][i]
    for i in a.locator('.medals90 button').all():
        i.click()
        assert i.get_attribute('data-honor')==a.locator('#award90 span').get_attribute('data-t')
    for code,pack in packs.items():
        a.click('#language90')
        a.locator('[data-locale="'+code+'"]').click()
        expect(a.locator('html')).to_have_attribute('lang',code)
        expect(a.locator('#landing86 h1 span').first).to_have_text(pack['play'])
        expect(a.locator('#move90')).to_contain_text(pack['mate'])
        assert a.locator('#filmBoard90').evaluate('e=>getComputedStyle(e).direction==="ltr"')
        if code=='ar':assert a.locator("html").get_attribute('dir')=='rtl'
        assert a.evaluate('''pack=>Object.keys(pack).length===96 && Object.keys(pack).every(k=>pack[k] && window.publicLocale90.t(k)===pack[k])''',pack),code
        for w in (320,390,768,1366):
            a.set_viewport_size(dict(width=w,height=844))
            assert a.evaluate('''document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('#landing86 button,.diagram86,#landing86 h1,.free86')].filter(e=>e.offsetWidth).every(e=>e.getBoundingClientRect().right<=innerWidth+1 && e.getBoundingClientRect().left>=-1 && e.scrollWidth<=e.clientWidth+1)'''),(code,w)
    a.set_viewport_size(dict(width=390,height=844))
    a.click('#language90')
    a.fill('#find90','espanol')
    expect(a.locator('#languageList90 button')).to_have_count(1)
    a.press('#find90','Enter')
    expect(a.locator('html')).to_have_attribute('lang','es')
    a.reload()
    expect(a.locator('html')).to_have_attribute('lang','es')
    a.click('#login86')
    expect(a.locator('#passwordLogin')).to_have_text(packs['es']['login'])
    expect(a.locator('#switchAuth')).to_have_text(packs['es']['new'])
    expect(a.locator('#authPrompt')).to_have_text(packs['es']['prompt'])
    a.click('#switchAuth')
    expect(a.locator('#registerPlayer')).to_have_text(packs['es']['register'])
    expect(a.locator('#switchAuth')).to_have_text(packs['es']['existing'])
    expect(a.locator('body')).to_have_attribute('data-public-theme','light')
    a.click('#dismissAccount90');a.wait_for_selector('#access90',state='hidden');a.click('#theme90')
    expect(a.locator('body')).to_have_attribute('data-public-theme','dark')
    print('PASS',len(packs)+1,'locales, RTL, labels, four widths, saved language and light/dark, login and registration')
    a.locator('#choices90 button').nth(1).click()
    expect(a.locator('#train')).to_be_visible()
    assert a.evaluate("color==='b' && lesson.id===9")
    a.evaluate("page('online')")
    expect(a.locator('#access90')).to_be_visible()
    expect(a.locator('#online')).to_be_hidden()
    a.keyboard.press('Escape')
    expect(a.locator('#access90')).to_be_hidden()
    member_open(a,base+'?go=opening-9-b')
    expect(a.locator('#train')).to_be_visible()
    assert a.evaluate("color==='b' && lesson.id===9")
    assert not errors,errors
    print('PASS guest opening, online lock, side and lesson for verified member')
    b.close()

# Simulate limited browser support. Test discovery, opt-in, public-text-only
# input, cache restore and an unavailable pair without downloading a model.
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=['--no-sandbox'])
    a=b.new_page(service_workers='block',reduced_motion='reduce')
    a.set_default_timeout(6000)
    a.add_init_script("""window.inputs90=[];
      Object.defineProperty(window,'Translator',{value:{
        availability: async o=>['th','sr-Latn'].includes(o.targetLanguage)?'downloadable':'unavailable',
        create: async o=>({
          translate: async text=>{window.inputs90.push(text);return 'fixture '+text},
          destroy:()=>{}
        })
      }})""")
    a.route('https://*.supabase.co/**',lambda r:r.fulfill(json=dict(external=dict(google=True)),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}))
    a.goto(base+'?account=1')
    a.fill('#email','private@example.invalid')
    a.fill('#playerPassword','private-credentials')
    a.click('#language90')
    a.wait_for_selector('[data-locale="th"]')
    assert a.evaluate('inputs90.length===0')
    assert not a.locator('[data-locale="da"]').count()
    a.fill('#find90','sr-Latn')
    a.click('[data-locale="sr-Latn"]')
    expect(a.locator('html')).to_have_attribute('lang','sr-Latn')
    assert a.evaluate('inputs90.length===96 && inputs90.every(t=>!t.includes("private"))')
    expect(a.locator('#email')).to_have_value('private@example.invalid')
    a.reload()
    expect(a.locator('html')).to_have_attribute('lang','sr-Latn')
    assert a.evaluate('inputs90.length===0')
    print('PASS simulated browser language discovery, custom script, opt-in, input isolation, cache restore')
    b.close()
