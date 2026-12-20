"""Two isolated touch clients, real chess rules and an ephemeral Postgres database.
Only the network and the version notifications are simulated. No production traffic.
"""
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
import json,subprocess,os
db=subprocess.Popen(['node','tests/clocks.mjs','--browser'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
def command(who,**fields):
    db.stdin.write(json.dumps(dict(who=who,**fields))+'\n')
    db.stdin.flush()
    return json.loads(db.stdout.readline())
errors=[]
writes=[]
def route(who):
    def handle(r):
        if 'academy-public' not in r.request.url:return r.abort()
        data=r.request.post_data_json
        if data.get('op') not in ['lobby','move','read','rematch','offer','accept','resign','cancel']:return r.abort()
        reply=command(who,**data)
        if data['op']=='move':writes.append((data,reply))
        r.fulfill(json=reply,status=400 if 'error' in reply else 200,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'})
    return handle
def hint(a,v):
    a.evaluate('v=>matchSocket.hint(v)',v)
def play(a,uci):
    for square in (uci[:2],uci[2:]):
        a.tap('#liveBoard [data-square="'+square+'"]')
try:
    assert db.stdout.readline().strip()=='ready'
    waiting=command(0,op='friend',seconds=300,inc=3)
    game=command(1,op='join',id=waiting['id'])
    assert not game['waiting']
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
        def player(who):
            a=b.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True,service_workers='block')
            a.add_init_script("""window.WebSocket=class {
              constructor(){window.matchSocket=this;this.readyState=1}
              close(){this.readyState=3}
              hint(v){this.onmessage({data:JSON.stringify({topic:'realtime:academy:'+'%s',event:'broadcast',payload:{event:'changed',payload:{v}}})})}
            }"""%game['id'])
            a.on('pageerror',lambda e:errors.append(str(e)))
            a.route('https://*.supabase.co/**',route(who))
            a.set_default_timeout(7000)
            member_open(a,'http://127.0.0.1:8105/?go=online')
            expect(a.locator('#liveBoard .sq')).to_have_count(64)
            return a
        white_id=int(game['side']=='w')
        w=player(white_id)
        black=player(1-white_id)
        play(black,'e7e5')
        play(w,'e2e4')
        expect(w.locator('#liveMoves')).to_have_text('1. e4')
        hint(black,game['version']+1)
        expect(black.locator('#liveMoves')).to_have_text('1. e4 e5')
        hint(w,game['version']+2)
        expect(w.locator('#liveMoves')).to_have_text('1. e4 e5')
        assert len(writes)==2
        assert 'Stale' in command(white_id,**writes[0][0])['error']
        play(w,'d1h5')
        expect(w.locator('#liveMoves')).to_contain_text('Qh5')
        # Drop a signal to verify the fallback catches up without user action.
        expect(black.locator('#liveMoves')).to_contain_text('Qh5',timeout=5000)
        for a,other,uci,san in [(black,w,'b8c6','Nc6'),(w,black,'f1c4','Bc4'),(black,w,'g8f6','Nf6'),(w,black,'h5f7','Qxf7#')]:
            play(a,uci)
            expect(a.locator('#liveMoves')).to_contain_text(san)
            hint(other,writes[-1][1]['version'])
            expect(other.locator('#liveMoves')).to_contain_text(san)
        assert len(writes)==7 and writes[-1][1]['result']=='1-0'
        for a in [w,black]:
            expect(a.locator('#liveMoves')).to_have_text('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#')
            expect(a.locator('#gameStatus')).to_contain_text('Checkmate')
            expect(a.locator('#liveBoard .mateCrown')).to_have_count(1)
            expect(a.locator('#mateResult')).to_contain_text('Checkmate')
            expect(a.locator('#mateHeading')).to_have_text('You won!' if a==w else 'You lost')
            expect(a.locator('#learnPanel')).to_be_hidden()
        black.click('#mateResult button:text-is("Review game")')
        assert black.input_value('#trainingSide')=='b'
        assert 'Qxf7#' in black.input_value('#reviewPGN')
        expect(black.locator('#reviewStatus')).to_contain_text('Review complete',timeout=45000)
        w.click('#mateResult button:text-is("Play again")')
        expect(w.locator('#gameStatus')).to_contain_text('Waiting for rematch')
        assert not errors,errors
        print('PASS two players, premove, stale replay rejection, missed update recovery, seven commits, checkmate and synchronized notation')
        b.close()
finally:
    db.terminate()
