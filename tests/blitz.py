"""Two touch browsers. Real game RPC, pgcrypto, validator and client. Local transport only."""
import json,os,subprocess,time
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
db=subprocess.Popen(['node','tests/stream.mjs','--browser'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
game=json.loads(db.stdout.readline())
def call(side,body):
    db.stdin.write(json.dumps(dict(**body,side=side))+'\n')
    db.stdin.flush()
    return json.loads(db.stdout.readline())
reads=[]; errors=[]; writes=[]
def route(side):
    def handle(r):
        if 'academy-public' not in r.request.url:return r.abort()
        body=r.request.post_data_json
        if body.get('op') not in ['lobby','move','read']:return r.abort()
        if body['op']=='read':reads.append(side)
        if body['op']=='move':
            writes.append('http')
            resp=call(side,body)['data']
        else:resp=call(side,body)
        r.fulfill(json=resp,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'})
    return handle
def play(a,uci):
    for sq in (uci[:2],uci[2:]):
        a.tap('#liveBoard [data-square="'+sq+'"]')
def packet(a,msg):
    a.evaluate('msg=>rt.push(msg)',msg)
def wait_send(a):
    expect(a.locator('body')).to_have_attribute('data-sent','yes')
    return a.evaluate("()=>{document.body.removeAttribute('data-sent');return outbox.shift()}")
def deliver(side,frame,target,actor):
    assert frame['body']['op']=='move'
    writes.append(frame['body']['move'])
    res=call(side,frame['body'])
    packet(target,res['packet'])
    packet(actor,res['packet'])
    return res
def ack(a,frame,res):
    a.evaluate("x=>fast.ack(x)",dict(n=frame['n'],data=res['data']))
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    def player(side):
        a=b.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True,service_workers='block')
        a.add_init_script("""window.outbox=[];window.WebSocket=class {
          constructor(url){this.readyState=1;if(url.includes('/realtime/'))window.rt=this;else window.fast=this}
          close(){this.readyState=3;this.onclose?.()}
          send(s){outbox.push(JSON.parse(s));document.body.dataset.sent="yes"}
          ack(reply){this.onmessage({data:JSON.stringify(reply)})}
          push(payload){this.ack({topic:'realtime:academy:'+'%s',event:'broadcast',payload:{event:'changed',payload}})}
        }"""%game['id'])
        a.route('https://*.supabase.co/**',route(side))
        a.on('pageerror',lambda e:errors.append(str(e)))
        a.set_default_timeout(7500)
        member_open(a,'http://127.0.0.1:8105/?go=online')
        expect(a.locator('#liveBoard .sq')).to_have_count(64)
        a.wait_for_function("!!window.fast")
        return a
    white=player("w"); black=player("b")
    play(black,'e7e5')
    play(white,'e2e4')
    first=wait_send(white)
    before=len(reads)
    one=deliver('w',first,black,white)
    second=wait_send(black)
    assert second['body']['move']=='e7e5'
    two=deliver('b',second,white,black)
    expect(white.locator('#liveMoves')).to_have_text('1. e4 e5')
    expect(black.locator('#liveMoves')).to_have_text('1. e4 e5')
    ack(white,first,one)
    ack(black,second,two)
    packet(white,one['packet'])
    assert len(reads)==before,reads
    expect(white.locator('#liveMoves')).to_have_text('1. e4 e5')
    assert writes==['e2e4','e7e5']
    print("PASS two sealed moves without follow-up reads, premove before HTTP/socket acknowledgement, ignored late response",flush=True)
    # Bad authentication cannot advance either board. Re-read the server to recover.
    packet(white,dict(v=two['data']['version']+1,w="f"*512))
    white.wait_for_timeout(350)
    expect(white.locator('#liveMoves')).to_have_text('1. e4 e5')
    assert len(reads)>before
    white.evaluate('fast.close()')
    play(white,'g1f3')
    expect(white.locator('#liveMoves')).to_contain_text('Nf3')
    assert writes==['e2e4','e7e5','http']
    expect(black.locator('#liveMoves')).to_contain_text('Nf3',timeout=5500)
    assert not errors,errors
    print("PASS forged broadcast ignored, HTTP fallback when disconnected and missed notification recovery",flush=True)
    b.close()
finally:db.terminate()
