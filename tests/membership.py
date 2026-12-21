"""Exercise the real auth UI with in-memory Auth and RPC responses only."""
import os
from playwright.sync_api import sync_playwright,expect
base='http://127.0.0.1:8105/'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 a=b.new_page(service_workers='block',viewport=dict(width=390,height=844))
 a.set_default_timeout(9000)
 errors=[];calls=[];profiles=[];signups=[]
 a.on("pageerror",lambda e:errors.append(str(e)))
 user=dict(id='00000000-0000-0000-0000-000000000001',email_confirmed_at='2026-12-20',email='sample@example.invalid')
 session=dict(access_token='member-test',refresh_token='refresh',user=user)
 handle=None;state="empty";waiting=False;people=[]
 def api(route):
    global handle
    req=route.request
    path=req.url.split('?')[0]
    name=path.split('/')[-1]
    headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}
    def send(data,status=200):return route.fulfill(json=data,status=status,headers=headers)
    if req.method=='OPTIONS':return send({})
    calls.append(name)
    if name=='settings':return send(dict(external=dict(google=True)))
    if name=='signup':
        signups.append(req.post_data_json)
        return send(dict(id=user['id']))
    if name=='token':return send(session)
    if name=='academy_watch':return send(dict(games=[],count=0))
    if req.headers.get('authorization')!='Bearer member-test':
        errors.append('unauthorized '+name);return send({},401)
    if name=='user':return send(user)
    if name=='academy_membership':return send(dict(verified=True,handle=handle))
    if name=='academy_first_profile':
        profiles.append(req.post_data_json)
        if len(profiles)==1:return send(False)
        handle=req.post_data_json['player_name']
        return send(True)
    if name=='academy_progress':return send([])
    if name=='save_academy_v81':return send(1)
    if name=='academy_watch':return send(dict(games=[],count=0))
    if name=='academy-public':
        op=req.post_data_json
        if op.get('task')=='activity':
            if state=='error':return send({},502)
            queues=[dict(seconds=180,inc=2,n=1,ttl=60,rated=False)] if waiting else []
            return send(dict(named=True,scope='hidden',availability=state,people=people,queues=queues))
        if op.get('op')=='lobby':return send(dict(stats=dict(wins=0,draws=0,games=0),name=handle,history=[],rating=1200,leaders=[]))
    return send({})
 a.route('https://*.supabase.co/**',api)
 a.goto(base+'?go=online')
 expect(a.locator('#credentials')).to_be_visible()
 expect(a.locator('#google')).to_be_visible()
 assert a.evaluate("typeof page==='undefined'")
 assert not a.locator('#signupLevel,#profileLevel,#streams,[data-page=streams]').count()
 assert not a.locator('main > section:visible:not(#account)').count()
 assert set(calls)=={'settings'},calls
 if os.getenv('SHOTS'):a.screenshot(path='/tmp/signin81.png')
 a.goto(base+'puzzle/?id=test')
 expect(a.locator('#side')).to_be_visible()
 a.goto(base+'?go=watch')
 expect(a.locator('#watch')).to_be_visible()
 a.evaluate("openAccess90(true,'watch')")
 a.fill('#email',user['email']);a.fill('#playerPassword','sample-password-81')
 a.click('#registerPlayer')
 expect(a.locator('#cloudInfo')).to_contain_text('inbox')
 expect(a.locator('#access90')).to_be_visible()
 expect(a.locator('#passwordLogin')).to_be_visible()
 expect(a.locator('#registerPlayer')).to_be_hidden()
 expect(a.locator('#email')).to_have_value(user['email'])
 expect(a.locator('#playerPassword')).to_have_value('')
 assert a.evaluate("sessionStorage.getItem('gm-destination81')")=='?go=watch'
 assert set(signups[0])=={'email','password'}
 expect(a.locator('#welcome81')).to_be_hidden()
 a.fill('#playerPassword','sample-password-81')
 a.click('#passwordLogin')
 expect(a.locator('#welcome81')).to_be_visible()
 if os.getenv('SHOTS'):a.screenshot(path='/tmp/skill81.png')
 a.keyboard.press("Escape")
 expect(a.locator('#welcome81')).to_be_visible()
 a.fill('#name81','Example')
 a.click('#profile81 [type=submit]')
 assert not profiles
 a.check('input[name=skill][value="1200"]')
 a.click('#profile81 [type=submit]')
 expect(a.locator('#setupStatus81')).to_contain_text('unavailable')
 a.fill('#name81','PlayerSample')
 a.click('#profile81 [type=submit]')
 expect(a.locator('body')).not_to_have_class('locked81')
 a.wait_for_selector('#watch')
 assert "username is permanent" in a.locator('#profile81').text_content()
 assert profiles[-1]==dict(player_name='PlayerSample',starting_rating=1200)
 assert not errors,errors
 print('PASS member-only deep links, signup before placement, mandatory first login, collision, starting Elo and spectating')
 a.reload()
 a.wait_for_selector('#activityBell')
 expect(a.locator('#welcome81')).to_be_hidden()
 expect(a.locator('#activityBell')).to_have_attribute("data-presence","empty")
 assert len(profiles)==2
 expect(a.locator('#welcome84')).to_be_visible()
 a.click('#skip84')
 expect(a.locator('#welcome84')).to_be_hidden()
 a.click('#activityBell')
 a.click('#activityPrefs summary')
 a.check('#friendOnly84')
 a.click('#closeActivity')
 people=[dict(handle='Other',friend=False,away=False)]
 state='active'
 a.evaluate("window.dispatchEvent(new Event('online'))")
 expect(a.locator('#activityBell')).to_have_attribute("data-presence","active")
 expect(a.locator('#activityDot')).to_be_hidden()
 people.append(dict(handle='Teammate',friend=True,away=False))
 a.evaluate("window.dispatchEvent(new Event('online'))")
 expect(a.locator('#activityOpen')).to_contain_text("Teammate is online")
 expect(a.locator('#activityDot')).to_have_text('1')
 people=[];state='empty'
 print("PASS onboarding skip and friends-only online alerts")
 assert a.evaluate("document.documentElement.scrollWidth<=innerWidth")
 def check(value):
    a.evaluate("window.dispatchEvent(new Event('online'))")
    expect(a.locator('#activityBell')).to_have_attribute("data-presence",value)
    return a.locator('#activityBell').evaluate("x=>getComputedStyle(x).color")
 red=check("empty")
 state='away';yellow=check("away")
 state='active';green=check("active")
 waiting=True;state='empty';assert check("queue")==green
 waiting=False;state='error';grey=check("unknown")
 assert len(set([red,green,yellow,grey]))==4,(red,green,yellow,grey)
 print('PASS returning member, activity red / yellow / green, queue priority and disconnected state')
 state='empty'
 a.evaluate("page('account')")
 a.click('#logout')
 expect(a.locator('#credentials')).to_be_visible()
 assert a.evaluate("typeof page==='undefined'")
 assert not errors,errors
 print('PASS logout returns to locked login')
 b.close()
