"""Activity flows with two member tabs and one guest. No production users or games."""
import json,os,subprocess
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
db=subprocess.Popen(['node','tests/social.mjs','--browser'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
assert db.stdout.readline().strip()=='ready'
headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}
errors=[]
def sql(who,**args):
    db.stdin.write(json.dumps({**args,'who':who})+'\n')
    db.stdin.flush()
    result=json.loads(db.stdout.readline())
    assert not 'error' in result,result
    return result
def refresh(a):
    with a.expect_response(lambda r:r.url.endswith('academy-public') and r.request.method=='POST' and r.request.post_data_json.get('task')=='activity'):
        a.evaluate('document.dispatchEvent(new Event("visibilitychange"))')
    a.wait_for_timeout(120)
def snap(a,name):
    if os.getenv("SHOTS"):a.screenshot(path='/tmp/alert69'+name+'.png')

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
        if who!=4:a.add_init_script("""sessionStorage.setItem("gm-auth-tab-v1",JSON.stringify({access_token:"fixture",refresh_token:"fixture",user:{id:"00000000-0000-0000-0000-000000000001"}}))""")
        a.on('pageerror',lambda e:errors.append(str(e)))
        member_open(a,'http://127.0.0.1:8105/')
        return a
    one=seat(0)
    two=seat(1)
    guest=seat(4)
    one.click('#activityBell')
    expect(one.locator('#activityStatus')).to_contain_text('Updated')
    expect(one.locator('#waitingList')).to_contain_text('No open searches')
    one.click('#activityPrefs summary')
    expect(one.locator('#activityScope')).to_have_value("hidden")
    one.select_option('#activityScope','listed')
    expect(one.locator('#scopeFeedback')).to_contain_text("saved")
    one.click('#closeActivity')
    refresh(two)
    expect(two.locator('#activityOpen')).to_contain_text('One is online')
    expect(two.locator('#activityDot')).to_have_text("1")
    snap(two,'arrive')
    two.click('#activityOpen')
    expect(two.locator('#activityDot')).to_be_hidden()
    expect(two.locator('#onlineList button')).to_have_text('One')
    two.click('#onlineList button')
    expect(two.locator('#playerContent')).to_contain_text('One')
    expect(two.locator('#playerContent .present69')).to_have_text("Online")
    two.evaluate("page('home')")
    refresh(two)
    expect(two.locator('#activityDot')).to_be_hidden()
    print("PASS opt-in presence, notification, badge, profile and no repeat",flush=True)
    first=sql(0,op="queue",seconds=1050,inc=7,rated=True)
    assert first['waiting']
    refresh(two)
    expect(two.locator('#activityDot')).to_have_text("1")
    two.click('#activityBell')
    expect(two.locator('#waitingList')).to_contain_text("17.5 min + 7 sec")
    expect(two.locator('#waitingList')).to_contain_text("Rated")
    expect(two.locator('#onlineList')).to_contain_text("Queuing")
    for width in [320,390,440,768,1280,390]:
        two.set_viewport_size(dict(width=width,height=844))
        assert two.evaluate('document.documentElement.scrollWidth<=innerWidth && activityPanel.scrollWidth<=activityPanel.clientWidth'),width
    snap(two,'queue')
    guest.click('#activityBell')
    expect(guest.locator('#waitingList')).to_contain_text('1 player waiting')
    expect(guest.locator('#waitingList')).not_to_contain_text('One')
    expect(guest.locator('#waitingList button')).to_have_text('Set name')
    expect(guest.locator('#visibilityLabel')).to_be_hidden()
    guest.click('#closeActivity')
    two.click('#waitingList .set69')
    expect(two.locator('#pace')).to_contain_text("17.5 min + 7 sec")
    expect(two.locator('#netState')).to_contain_text('Rated match')
    assert sql(0,op='read',id=first['id'])['waiting']
    two.click('#rated')
    expect(two.locator('#liveBoard .sq')).to_have_count(64)
    expect(two.locator('#activityBell')).to_be_hidden()
    assert sql(2,op='social',task='activity')['queues']==[]
    print("PASS hidden player privacy, clock preview, manual opt-in match, quiet board and paired search removal",flush=True)
    # Daily searches remain available without revealing private invitations.
    daily=sql(2,op="queue",seconds=259200,inc=0,rated=False)
    refresh(guest)
    expect(guest.locator('#activityOpen')).to_contain_text('3 days per move')
    guest.click('#activityDismiss')
    guest.click('#activityBell')
    guest.click('#activityPrefs summary')
    guest.uncheck('#notifyQueue')
    guest.click('#closeActivity')
    sql(2,op='cancel',id=daily['id'])
    guest.evaluate('document.dispatchEvent(new Event("visibilitychange"))')
    guest.wait_for_timeout(100)
    pending=sql(2,op="queue",seconds=300,inc=3,rated=False)
    guest.evaluate('document.dispatchEvent(new Event("visibilitychange"))')
    guest.wait_for_timeout(100)
    expect(guest.locator('#activityDot')).to_be_hidden()
    member_reload(guest)
    guest.click('#activityBell')
    guest.click('#activityPrefs summary')
    expect(guest.locator('#notifyQueue')).not_to_be_checked()
    expect(guest.locator('#waitingList button')).to_have_text('Set clock')
    guest.click('#waitingList .set69')
    expect(guest.locator('#pace')).to_contain_text('5 min + 3 sec')
    sql(2,op='cancel',id=pending['id'])
    private=sql(2,op="friend",seconds=600,inc=0,rated=False)
    guest.click('#activityBell')
    expect(guest.locator('#waitingList')).to_contain_text('No open searches')
    guest.keyboard.press('Escape')
    expect(guest.locator('#activityPanel')).to_be_hidden()
    assert not errors,errors
    print("PASS Daily alert, muted alerts after reload, member casual shortcut, cancellation and private invite filtering",flush=True)
finally:db.terminate()
