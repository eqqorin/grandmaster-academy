"""Local Playwright integration test. Run with HTTP server on 8105."""
import json,os,subprocess
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
db=subprocess.Popen(['node','tests/clocks.mjs','--browser'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
assert db.stdout.readline().strip()=='ready'
def call(obj):
    db.stdin.write(json.dumps(obj)+'\n')
    db.stdin.flush()
    return json.loads(db.stdout.readline())
requests=[]
def route(r):
    if not r.request.url.split('?')[0].endswith('academy-public'):return r.abort()
    requests.append(r.request.post_data_json)
    result=call(requests[-1])
    r.fulfill(json=result,status=400 if 'error' in result else 200,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'})
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=['--no-sandbox'])
    a=b.new_page(service_workers='block',viewport=dict(width=390,height=844))
    errors=[]
    a.on('pageerror',lambda e:errors.append(str(e)))
    a.route('https://*.supabase.co/**',route)
    a.set_default_timeout(5500)
    a.add_init_script("""window.WebSocket=class{readyState=1;close(){}};
    Object.defineProperty(navigator,"share",{value:async data=>{window.shared=data}});
    sessionStorage.setItem("gm-auth-tab-v1",JSON.stringify({access_token:"local",refresh_token:"fixture",user:{id:"00000000-0000-0000-0000-000000000001"}}))""")
    member_open(a,'http://127.0.0.1:8105/')
    expect(a.locator('#user78')).to_have_text("One")
    assert not any(r['op'] in ('queue','friend') for r in requests)
    for seconds,action,op in [(300,'#start78','queue'),(600,'#friend78','friend')]:
        a.click('[data-seconds="'+str(seconds)+'"]')
        a.click(action)
        expect(a.locator('#gameActions button:text-is("Cancel")')).to_be_visible()
        queued=[r for r in requests if r['op']==op]
        assert len(queued)==1 and queued[0]['seconds']==seconds and not queued[0].get('rated')
        if op=='friend': expect(a.locator('#shareUrl')).to_be_visible()
        a.click('#gameActions button:text-is("Cancel")')
        expect(a.locator('#gameStatus')).to_contain_text('Cancelled')
        a.click('#gameActions button:text-is("Back to lobby")')
        expect(a.locator('#netState')).to_contain_text('Ready')
        a.click('[data-destination=home]')
    print("PASS profile, explicit 5 minute search and private 10 minute link")
    a.click('[data-destination=online]')
    expect(a.locator('#rated')).to_be_enabled()
    a.click('#pace')
    expect(a.locator('#clockOptions button')).to_have_count(25)
    for width in [320,390,440,768,1280]:
        a.set_viewport_size(dict(width=width,height=844))
        assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
    a.set_viewport_size(dict(width=390,height=844))
    a.click('[aria-label="3 days per move"]')
    expect(a.locator('#warmOption')).to_have_count(0)
    a.click('#rated')
    expect(a.locator('#gameStatus')).to_contain_text('Daily search')
    game=call(dict(who=1,op='queue',seconds=259200,inc=0,rated=True))
    assert not game['waiting']
    a.click('#gameActions button:text-is("Back to Daily games")')
    expect(a.locator('#dailyCards button')).to_have_count(1)
    a.click('#dailyCards button')
    expect(a.locator('#rules')).to_contain_text('3 days per move')
    a.click('[data-destination=home]')
    expect(a.locator('#dashboard62')).to_be_visible()
    member_reload(a)
    a.click('[data-destination=online]')
    expect(a.locator('#dailyCards button')).to_have_count(1)
    a.click('#customClock summary')
    a.fill('#clockMinutes','17.5')
    a.fill('#clockIncrement','7')
    a.click('#customApply')
    expect(a.locator('#pace')).to_contain_text('17.5 min + 7 sec')
    a.click('#invite')
    expect(a.locator('#rules')).to_contain_text('17.5 min + 7 sec')
    a.click('#shareInvite')
    link=a.evaluate('window.shared.url')
    assert link==a.locator('#shareUrl').input_value()
    assert link.startswith("http://127.0.0.1:8105/?play=friend#play=") and len(link.split('#play=')[-1])==36
    assert '17.5 min + 7 sec' in a.evaluate('window.shared.text')
    a.click('#gameActions button:text-is("Cancel")')
    expect(a.locator('#gameStatus')).to_contain_text('Cancelled')
    expect(a.locator('#mateResult')).to_have_count(0)
    assert not errors,errors
    print("PASS presets, Daily match, navigation and refresh, custom invitation")
finally:
 db.terminate()
