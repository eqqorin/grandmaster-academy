"""Check the signed-in dashboard, board preference and smaller layouts locally."""
import os
from playwright.sync_api import sync_playwright, expect
from member_fixture import member_open, member_reload

with sync_playwright() as p:
    webkit=os.getenv('WEBKIT')
    b=(p.webkit.launch(executable_path=webkit) if webkit else
       p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox']))
    a=b.new_page(viewport={'width':440,'height':956},service_workers='block',has_touch=True)
    # Provide valid CORS responses for background counters. Aborting a
    # preflight emits a WebKit access-control error even on handled fetches.
    def local_response(r):
        r.fulfill(json={'online':0,'active':0,'completed':0,'leaders':[],'history':[],'games':[],'rows':[]},
                  headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS',
                           'Access-Control-Allow-Headers':'authorization, apikey, content-type'})
    a.route('https://*.supabase.co/**',local_response)
    a.add_init_script("""(()=>{
      const original=window.fetch;
      window.fetch=(url,opt)=>String(url).includes('academy-kingdom') ?
        Promise.resolve(Response.json({online:0,active:0,completed:0})) : original(url,opt);
    })()""")
    errors=[]
    a.on('pageerror',lambda e:errors.append(str(e)))
    member_open(a,os.getenv('BOARD_URL','http://127.0.0.1:8105/'))
    expect(a.locator('#puzzle78 > span')).to_have_count(64,timeout=25000)
    assert a.evaluate('document.body.classList.contains("member94")')
    assert a.evaluate("""()=>Promise.all(['court','emblems'].map(async name=>{
      const image=new Image();image.src='assets/'+name+'94.webp';await image.decode();
      return image.naturalWidth>600;
    })).then(items=>items.every(Boolean))""")
    expect(a.locator('#lessonBoard78')).to_be_hidden()
    expect(a.locator('.book94')).to_be_visible()
    for theme in ['dark','light']:
        a.evaluate('t=>document.body.dataset.ui=t',theme)
        a.evaluate("user78.textContent='LongestPlayerName000';elo94.textContent='2100 Elo';elo94.hidden=false")
        for w,h in [(320,568),(390,844),(440,956),(844,390),(768,1024),(1024,768),(1366,768),(1920,1080)]:
            a.set_viewport_size(dict(width=w,height=h))
            assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'),(theme,w)
            assert a.locator('#start78').evaluate("""e=>{
              const r=e.getBoundingClientRect();
              return r.left>=0 && r.right<=innerWidth+1 && r.height>=44
            }"""),(theme,w)
            expect(a.locator('#puzzle78')).to_be_visible()
    a.evaluate("page('settings')")
    a.check('#mini94')
    a.evaluate("page('home')")
    expect(a.locator('#lessonBoard78')).to_be_visible()
    expect(a.locator('.book94')).to_be_hidden()
    member_reload(a)
    expect(a.locator('#lessonBoard78')).to_be_visible()
    a.evaluate("page('settings')")
    a.uncheck('#mini94')
    a.check('#eco84')
    a.evaluate("page('home')")
    assert a.locator('.quickEntry79').evaluate('e=>!getComputedStyle(e).backgroundImage.includes("court94")')
    expect(a.locator('#start78')).to_be_visible()
    expect(a.locator('#puzzle78')).to_be_visible()
    assert not errors,errors
    print('PASS member art, long names, 8 sizes × 2 themes, persistent board option, low power')
    b.close()
