"""Simulated browser seats, real private database RPC, no traffic to Supabase."""
import os,subprocess,json
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
db=subprocess.Popen(['node','tests/contact.mjs','--browser'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
ids=json.loads(db.stdout.readline())
game_id=ids['id']
waiting=True
headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}
errors=[]
def backend(who):
 def route(r):
    if r.request.url.endswith('academy-discord'):
        assert who==2 and r.request.post_data_json=={'action':'status'}
        return r.fulfill(json=dict(channels=['announcements','tournaments']),headers=headers)
    if r.request.url.endswith('academy_admin_summary') and who==2:
        return r.fulfill(json=dict(online=2,accounts=2,profiles=2,saved=0,members=2,playing=1,waiting=0,newAccounts=2,synced=1,active=2,results=dict(today=0,total=0,rated=0,draws=0,mates=0,timeouts=0)),headers=headers)
    if not r.request.url.split('?')[0].endswith('academy-public'):return r.abort()
    data=r.request.post_data_json
    if data['op']=='contact':
        if data['task'] in ('chat_ask','chat_accept','chat_send'):
            assert data.get('topic') == 'age13_265'
        db.stdin.write(json.dumps({**data,'who':who})+'\n')
        db.stdin.flush()
        reply=json.loads(db.stdout.readline())
    elif data['op']=='lobby':
        reply={'active':game_id}
    else:
        reply=dict(id=game_id,side='w' if who==0 else 'b',white='PlayerOne',black='Member',seconds=600,inc=0,kind='queue',waiting=waiting,moves=[],version=0 if waiting else 1,white_ms=600000,black_ms=600000)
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
        if who==2:
            a.add_init_script("""sessionStorage.setItem("gm-auth-tab-v1",JSON.stringify({access_token:"fixture",refresh_token:"fixture",user:{id:"00000000-0000-0000-0000-000000000001"}}))""")
        a.on('pageerror',lambda e:errors.append(str(e)))
        member_open(a,'http://127.0.0.1:8105/')
        return a
    one=seat(0)
    one.click('[data-destination=online]')
    expect(one.locator('#gameStatus')).to_contain_text('Looking for a casual opponent')
    one.wait_for_timeout(8500)
    expect(one.locator('#liveBoard')).to_be_hidden()
    expect(one.locator('#chatBox')).to_be_hidden()
    expect(one.locator('#gameActions button:text-is("Cancel")')).to_be_visible()
    waiting=False
    expect(one.locator('#liveBoard .sq')).to_have_count(64)
    one.click('#chatSummary')
    expect(one.locator('#chatInfo')).to_contain_text('13 or older')
    one.click('button:text-is("Request chat")')
    expect(one.locator('#chatSummary')).to_contain_text('Invitation sent')
    expect(one.locator('#chatText')).to_be_hidden()
    two=seat(1)
    two.click('[data-destination=online]')
    expect(two.locator('#chatSummary')).to_contain_text('Invitation received')
    two.click('#chatSummary')
    expect(two.locator('#chatInfo')).to_contain_text('13 or older')
    two.click('button:text-is("Accept chat")')
    two.fill('#chatText','Good luck! Ready for a rematch after this?')
    two.click('#chatCompose button')
    expect(two.locator('#chatLog')).to_contain_text('Good luck!')
    for w in (320,390,440,768,1280,390):
        two.set_viewport_size(dict(width=w,height=844))
        assert two.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
        assert two.locator('#chatCompose button').evaluate('b=>{const r=new Range();r.selectNodeContents(b);return r.getClientRects().length===1}'),w
    if os.getenv('SHOTS'):
        two.locator('#chatBox').evaluate("el=>el.scrollIntoView({block:'center'})")
        two.wait_for_timeout(350)
        two.screenshot(path='/tmp/GMA-Chat.png')
    two.fill('#chatText','<b>Hello!</b>')
    two.click('#chatCompose button')
    expect(two.locator('#chatLog')).to_contain_text('<b>Hello!</b>')
    one.click('#chatSummary')
    one.click('#chatSummary')
    expect(one.locator('#chatLog')).to_contain_text('<b>Hello!</b>')
    expect(one.locator('#chatLog b')).to_have_count(0)
    one.on('dialog',lambda d:d.accept())
    one.locator('#chatLog button').last.click()
    expect(one.locator('#chatInfo')).to_contain_text('reported')
    expect(one.locator('#chatText')).to_be_hidden()
    member_open(one,'http://127.0.0.1:8105/?go=support')
    if os.getenv('SHOTS'):one.screenshot(path='/tmp/GMA-Support.png')
    one.select_option('#feedbackType','bug')
    one.fill('#feedbackText','The display needs help.')
    one.click('#submitFeedback')
    expect(one.locator('#myTickets')).to_contain_text('The display needs help.')
    owner=seat(2)
    owner.evaluate("page('account')")
    owner.click('#adminPanel > summary')
    expect(owner.locator('#discord-channel option')).to_have_count(2)
    expect(owner.locator('#discord-send')).to_be_enabled()
    expect(one.locator('#discord-send')).to_be_hidden()
    owner.click('#ticketPanel summary')
    expect(owner.locator('#ticketInbox')).to_contain_text('<b>Hello!</b>')
    row=owner.locator('#ticketInbox article').filter(has_text="The display needs help.")
    row.locator('textarea').fill('Thanks! Fixed it.')
    row.locator('button').click()
    expect(row).to_have_count(0)
    one.click('#refreshTickets')
    expect(one.locator('#myTickets')).to_contain_text('Thanks! Fixed it.')
    assert not errors,errors
    print('PASS 8.5 second queue, handoff, two-seat chat consent, plain text, report and admin reply')
finally:
 db.terminate()
