"""Two isolated member browsers. Local Postgres, synthetic mics and real local WebRTC."""
import json,os,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from member_fixture import member_open

# The test browser can be isolated to loopback. Supply a minimal localhost
# STUN Binding response so it gathers a candidate without any external traffic.
import socket,struct,threading
udp=socket.socket(socket.AF_INET,socket.SOCK_DGRAM)
udp.bind(('127.0.0.1',0))
def serve():
    while True:
        pkt,(ip,port)=udp.recvfrom(2048)
        if pkt[:2]!=b'\0\1': continue
        if len(pkt)<20:continue
        udp.sendto(b'\x01\x01\x00\x0c'+pkt[4:20]+b'\0\x01\0\x08\0\x01'+struct.pack('!H',port)+socket.inet_aton(ip),(ip,port))
threading.Thread(target=serve,daemon=True).start()
db=subprocess.Popen(['node','tests/rooms96.mjs','--browser'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
base='http://127.0.0.1:8105/'
headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}
errors=[]
requests=[]
finished=False
shift=0
def send(obj):
    db.stdin.write(json.dumps(obj)+'\n')
    db.stdin.flush()
    return json.loads(db.stdout.readline())
def route(i):
    def serve(r):
        url=r.request.url.split('?')[0]
        if r.request.method=='OPTIONS':return r.fulfill(json={},headers=headers)
        if r.request.method!='POST':return r.abort()
        data=r.request.post_data_json
        if url.endswith('/academy_room96'):
            requests.append((i,data['task']))
            response=send(dict(**data,who=i))
            if 'slot' in response:response['slot']+=shift
        elif url.endswith('/academy-public') and data.get('op')=='contact':
            response=send(dict(who=i,op='contact',task=data['task'],payload=data))
        elif url.endswith('/academy-public') and data.get('op')=='lobby':
            response={'active':game}
        elif url.endswith('/academy-public') and data.get('op')=='read':
            response=dict(id=game,side='w' if i==0 else 'b',white='DemoWhite',black='DemoBlack',seconds=300,inc=0,
                          kind='queue',waiting=False,moves=[],version=2 if finished else 1,white_ms=300000,black_ms=300000)
            if finished:response.update(result='1-0',reason='Resignation')
        elif url.endswith('/academy-public') and data.get('op')=='social' and data.get('task')=='block':
            response=send(dict(who=i,op='social',task='block',payload=data))
        elif url.endswith('/academy-kingdom'):response={'online':0,'active':0,'completed':0}
        else:return r.abort()
        if 'error' in response:errors.append((i,data.get('task'),response['error']))
        r.fulfill(json=response,status=400 if 'error' in response else 200,headers=headers)
    return serve
def capture(a,name,selector=None):
    if path:=os.getenv('CAPTURE96'):
        obj=a.locator(selector) if selector else a
        obj.screenshot(path=str(Path(path)/(name+'.png')))
def fit(a,w,h):
    a.set_viewport_size(dict(width=w,height=h))
    a.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))')
    assert a.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),w
try:
    game=json.loads(db.stdout.readline())['game']
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns',
          '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'])
        def new(i,w,h):
            a=b.new_page(viewport=dict(width=w,height=h),service_workers='block',has_touch=w<500,is_mobile=w<500)
            a.set_default_timeout(16000)
            a.route('https://*.supabase.co/**',route(i))
            a.on('pageerror',lambda e:errors.append(str(e)))
            a.on('dialog',lambda d:d.accept())
            a.add_init_script("""(()=>{
              window.WebSocket=class{readyState=1;close(){}};
              window.mics=[];window.peers=[];
              const mic=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
              navigator.mediaDevices.getUserMedia=async opt=>{
                const s=await mic(opt);window.mics.push(...s.getTracks());return s;
              };
              const Real=window.RTCPeerConnection;
              window.RTCPeerConnection=class extends Real{
                constructor(){super({iceServers:[{urls:"stun:127.0.0.1:PORT96"}]});window.peers.push(this)}
              };
            })()""".replace('PORT96',str(udp.getsockname()[1])))
            member_open(a,base)
            return a
        one,two=new(0,1440,940),new(1,440,956)
        expect(one.locator('#prompt96')).to_be_visible()
        assert not [r for r in requests if r[0]==1]
        for width in (1050,1100,1280,1366,1536,1920,1440):
            fit(one,width,940)
            assert one.evaluate("""()=>dashboard62.clientWidth>=660 && dashboard62.scrollWidth<=dashboard62.clientWidth+1 &&
             lounge96.getBoundingClientRect().left >= dashboard62.getBoundingClientRect().right &&
             lounge96.getBoundingClientRect().right<=innerWidth && lounge96.scrollWidth<=lounge96.clientWidth+1"""),width
        two.tap('#showLobby96')
        expect(two.locator('#sheet96 #prompt96')).to_be_visible()
        nudge=one.locator('#nudge96').inner_text()
        assert nudge==two.locator('#nudge96').inner_text()
        for w,h in [(320,568),(375,667),(390,844),(844,390),(440,956)]:
            fit(two,w,h)
            assert two.evaluate("""()=>say96.getBoundingClientRect().bottom<=innerHeight+1 &&
                feed96.clientHeight>60 && lounge96.scrollWidth<=lounge96.clientWidth+1"""),w
        capture(one,'desktop-empty')
        capture(two,'mobile-empty')
        two.tap('#hideLobby96')
        expect(two.locator('#sheet96')).to_be_hidden()
        capture(two,'mobile-home')
        two.tap('#showLobby96')
        one.fill('#say96','Anyone up for 5-minute blitz?')
        one.click('#write96 button')
        expect(two.locator('#feed96')).to_contain_text('Anyone up',timeout=12000)
        two.fill('#say96','I’m in! I’ll queue for 5 minutes.')
        two.tap('#write96 button')
        expect(one.locator('#feed96')).to_contain_text('I’m in',timeout=12000)
        capture(one,'desktop-chat')
        capture(two,'mobile-chat')
        shift=1
        expect(two.locator('#nudge96')).not_to_have_text(nudge,timeout=12000)
        one.fill('#say96','<img src=x onerror=alert(1)>')
        one.click('#write96 button')
        expect(two.locator('#feed96')).to_contain_text('<img',timeout=12000)
        assert not two.locator('#feed96 img').count()
        two.locator('#feed96 summary').last.click()
        two.locator('#feed96 button:text-is("Report")').last.click()
        expect(two.locator('#notice96')).to_contain_text('Reported')
        assert not '<img' in two.locator('#feed96').inner_text()
        print('PASS right rail, mobile sheet, live delivery both directions, automated prompt rotation, literal HTML, report')
        for t in (one,two):
            t.click('#queue96')
            expect(t.locator('#liveBoard .sq')).to_have_count(64,timeout=18000)
            expect(t.locator('#lounge96')).to_be_hidden()
            expect(t.locator('#voice96')).to_be_visible()
        logs=requests.count((0,'lobby'))
        one.click('#voiceTitle96')
        one.click('button:text-is("Request voice")')
        expect(one.locator('#voiceTitle96')).to_contain_text('Invitation sent')
        two.click('#voiceTitle96')
        expect(two.locator('#voiceTitle96')).to_contain_text('Invitation received',timeout=11000)
        two.click('#chatSummary')
        two.locator('#voice96').evaluate('(el)=>el.scrollIntoView({block:"center"})')
        two.evaluate("window.scrollBy(0,-210)")
        capture(two,'invite')
        two.click('button:text-is("Accept voice")')
        for t in (one,two):
            expect(t.locator('#voiceTitle96')).to_contain_text('Accepted',timeout=10000)
            assert t.evaluate('mics.length===0&&peers.length===0')
            expect(t.locator('#chatText')).to_be_hidden()
        one.click('button:text-is("Join with microphone")')
        two.click('button:text-is("Join with microphone")')
        for t in (one,two):
            try:
                expect(t.locator('#voiceTitle96')).to_contain_text('Live',timeout=24000)
            except AssertionError:
                for u in (one,two):
                    print(u.evaluate("()=>[voiceTitle96.textContent,voiceStatus96.textContent,...peers.map(p=>[p.iceConnectionState,p.signalingState])]"))
                print(requests[-14:],errors)
                raise
            t.wait_for_function("async()=>[...(await peers[0].getStats()).values()].some(r=>r.type==='inbound-rtp'&&r.packetsReceived>0)")
        assert requests.count((0,'lobby'))==logs
        one.click('button:text-is("Mute")')
        assert one.evaluate('mics.length===1&&!mics[0].enabled')
        one.click('button:text-is("Unmute")')
        assert one.evaluate('mics[0].enabled')
        capture(one,'voice','#voice96')
        print('PASS mutual voice consent, independent text lock, no premature mic, actual audio packets both ways, mute and unmute')
        two.click('button:text-is("Leave voice")')
        for t in (two,one):
            t.wait_for_function("()=>mics[0].readyState==='ended'&&peers[0].connectionState==='closed'")
        assert not errors,errors
        print('PASS leave stops both microphones and connections, no lobby reads during play')
        # A second call uses audio devices with no network candidates. The client
        # must release audio and leave the text feature available after failure.
        one.evaluate('()=>{window.RTCPeerConnection=class extends RTCPeerConnection {get localDescription(){return {sdp:""}}}}')
        one.click('button:text-is("Request voice")')
        expect(two.locator('#voiceTitle96')).to_contain_text('Invitation received',timeout=11000)
        two.click('button:text-is("Accept voice")')
        one.click('button:text-is("Join with microphone")')
        expect(one.locator('#voiceStatus96')).to_contain_text("Couldn’t connect directly",timeout=12000)
        assert one.evaluate('mics.length===2&&mics[1].readyState==="ended"')
        expect(two.locator('#chatSummary')).to_contain_text('Off')
        assert not errors,errors
        print('PASS no route to peer closes mic, keeps text controls available')
        b.close()
finally:db.terminate()
