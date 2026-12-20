"""Two isolated Chromium seats backed by the disposable database in social.mjs."""
import json,os,subprocess
from playwright.sync_api import sync_playwright,expect
db=subprocess.Popen(['node','tests/social.mjs','--browser'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
assert db.stdout.readline().strip()=='ready'
headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}
errors=[]
def backend(who):
 def route(r):
    if r.request.url.endswith('academy_players'):
        names=[dict(handle=n,rating=800,code=None) for n in ['One','Two']]
        if r.request.post_data_json.get('exact_name'):
            return r.fulfill(json=dict(handle=r.request.post_data_json['exact_name'],rating=800,games=0,wins=0,losses=0,draws=0,joined='2026-01-01',recent=[],history=[],mates=0),headers=headers)
        return r.fulfill(json=dict(players=names),headers=headers)
    if not r.request.url.split('?')[0].endswith('academy-public'):return r.abort()
    data=r.request.post_data_json
    if data['op'] in ['community','contact']:return r.abort()
    db.stdin.write(json.dumps({**data,'who':who})+'\n')
    db.stdin.flush()
    reply=json.loads(db.stdout.readline())
    r.fulfill(json=reply,status=400 if 'error' in reply else 200,headers=headers)
 return route
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    def seat(who):
        a=b.new_page(viewport=dict(width=390,height=844),service_workers='block')
        a.set_default_timeout(7000)
        a.route('https://*.supabase.co/**',backend(who))
        a.add_init_script('window.WebSocket=class{readyState=1;close(){}}')
        a.add_init_script("""sessionStorage.setItem("gm-auth-tab-v1",JSON.stringify({access_token:"fixture",refresh_token:"fixture",user:{id:"00000000-0000-0000-0000-000000000001"}}))""")
        a.on('pageerror',lambda e:errors.append(str(e)))
        a.goto('http://127.0.0.1:8105/')
        return a
    one=seat(0)
    two=seat(1)
    one.evaluate("window.openAcademyPlayer('Two')")
    one.click('button:text-is("Follow")')
    expect(one.locator('#playerContent')).to_contain_text('Unfollow')
    two.evaluate("page('circle')")
    two.click('button:text-is("Follow back")')
    expect(two.locator('#circle')).to_contain_text('Unfollow')
    two.locator('#circle input[type=checkbox]').check()
    expect(two.locator('#circle')).to_contain_text('Preference saved')
    one.evaluate("page('circle')")
    expect(one.locator('#circle')).to_contain_text('Two · Online')
    one.evaluate("page('groups66')")
    one.click('#groups66 summary')
    one.fill('[aria-label="Club name"]','Knights')
    one.click('button:text-is("Create and join")')
    expect(one.locator('#groups66')).to_contain_text('Knights · 0/5')
    two.evaluate("page('groups66')")
    two.click('#groups66 button:text-is("Join")')
    expect(two.locator('#groups66')).to_contain_text('Members · 2')
    one.evaluate("page('online')")
    expect(one.locator('#invite')).to_be_enabled()
    one.click('#invite')
    one.click('button:text-is("Invite only this friend")')
    expect(one.locator('#gameStatus')).to_contain_text('Challenge sent to Two')
    two.evaluate("page('home')")
    expect(two.locator('#turnAlert66')).to_contain_text("invitation")
    two.click('#turnAlert66')
    two.click('button:text-is("Accept challenge")')
    expect(two.locator('#liveBoard .sq')).to_have_count(64)
    expect(one.locator('#liveBoard .sq')).to_have_count(64)
    assert not errors,errors
    print('PASS profile follow, mutual presence, create/join club, private friend reservation, in-app alert and two-seat acceptance')
finally:
 db.terminate()
