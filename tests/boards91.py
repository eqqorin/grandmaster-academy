"""Check rendered square colors across independent board renderers and profiles."""
from playwright.sync_api import sync_playwright,expect
from member_fixture import member_open
import os

base=os.environ.get('BOARD_URL','http://127.0.0.1:8105/')
green=['rgb(238, 238, 210)','rgb(118, 150, 86)']
purple=['rgb(237, 229, 217)','rgb(146, 127, 164)']
ocean=['rgb(220, 232, 239)','rgb(84, 122, 153)']
custom=['rgb(221, 204, 187)','rgb(85, 68, 51)']
with sync_playwright() as p:
    options={'args':['--no-sandbox'],'executable_path':os.getenv('CHROMIUM')}
    if os.getenv('TEST_PROXY'):
        options.update(proxy={'server':os.environ['HTTPS_PROXY']},args=['--no-sandbox','--ignore-certificate-errors'])
    b=p.webkit.launch(executable_path=os.getenv('WEBKIT')) if os.getenv('WEBKIT') else p.chromium.launch(**options)
    a=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block',reduced_motion='reduce',ignore_https_errors=bool(os.getenv('TEST_PROXY')))
    a.set_default_timeout(24000)
    errors=[]
    a.on('pageerror',lambda e:errors.append(str(e)))
    if base.startswith('http://127.0.0.1'):a.route('https://*.supabase.co/**',lambda r:r.abort())
    def check(selector,palette=green):
        tiles=a.locator(selector)
        expect(tiles).to_have_count(64,timeout=15000)
        colors=tiles.evaluate_all("cells=>cells.map(s=>getComputedStyle(s).backgroundColor)")
        for idx,c in enumerate(colors):
            assert c==palette[(idx+idx//8)%2],(selector,idx,c,palette)
    a.goto(base)
    expect(a.locator('#landing86')).to_be_visible()
    for key in ('#filmBoard90','#review86','#choices90 button:first-child .diagram86'):
        tiles=a.locator(key+'>div:not(.last86)')
        for dark in [False,True]:
            cell=tiles.and_(a.locator('.dark86' if dark else ':not(.dark86)')).first
            expect(cell).to_have_css('background-color',green[int(dark)])
    a.click('#theme90')
    expect(a.locator('#filmBoard90 .dark86:not(.last86)').first).to_have_css('background-color',green[1])
    a.click('#explore90')
    expect(a.locator('#home')).to_be_visible()
    for name in ['puzzle78','lessonBoard78','dailyBoard78','peek67']:check('#'+name+'>span')
    print("PASS standard green on public replay, review, openings, light UI and dashboard boards")
    def visit(name):
        a.evaluate('name=>page(name)',name)
        expect(a.locator('#'+name)).to_be_visible()
    for name,id in [('arena','aboard'),('tactics','tboard'),('guessElo','board88'),('analysisBoard','board66'),('settings','appearancePreview')]:
        visit(name)
        check('#'+id+' .sq')
    visit('rush')
    a.click('#rushStart')
    check('#rushBoard .sq')
    a.click('#rushStart')
    visit('paths')
    a.locator('#syllabus article button').first.click()
    check('#studyBoard .sq')
    a.goto(base+'?go=opening-0-w')
    check('#board .sq')
    a.goto(base+'puzzle/?id=0000H')
    check('#board>button')
    print('PASS practice, tactics, Guess the Elo, analysis, settings, Rush, lessons, openings and standalone puzzle')
    a.set_viewport_size(dict(width=1366,height=900))
    a.goto(base+'?go=settings')
    expect(a.locator('#themeChoice')).to_have_value('forest')
    a.select_option('#themeChoice','ocean')
    check('#appearancePreview .sq',ocean)
    visit('home')
    check('#puzzle78>span',ocean)
    a.goto(base+'puzzle/')
    check('#board>button',ocean)
    a.goto(base+'?go=settings')
    a.select_option('#themeChoice','amethyst')
    a.reload()
    check('#appearancePreview .sq',purple)
    for id,value in [('lightChoice','#ddccbb'),('darkChoice','#554433')]:
        a.locator('#'+id).evaluate("(el,value)=>{el.value=value;el.dispatchEvent(new Event('input'))}",value)
    a.reload()
    check('#appearancePreview .sq',custom)
    a.goto(base+'puzzle/')
    check('#board>button',custom)
    a.goto(base+'?go=settings')
    a.click('#appearanceReset')
    check('#appearancePreview .sq')
    a.reload()
    check('#appearancePreview .sq')
    print('PASS desktop theme changes, explicit amethyst, custom colors, standalone page and reset')
    if base.startswith('http://127.0.0.1'):
        old='{"theme":"amethyst","piece":"heritage","coords":"off","palette":"gold","light":"#ede5d9","dark":"#927fa4"}'
        a.evaluate('old=>localStorage.setItem("gm-appearance",old)',old)
        a.reload()
        check('#appearancePreview .sq')
        expect(a.locator('#pieceChoice')).to_have_value('heritage')
        expect(a.locator('#coordChoice')).to_have_value('off')
        assert a.evaluate('localStorage.getItem("gm-appearance")')==old
        a.select_option('#themeChoice','ocean')
        member_open(a,base+'?go=settings')
        check('#appearancePreview .sq')
        print('PASS v90 saved default, unchanged stored settings and separate member preference')
    assert not errors,errors
    b.close()
