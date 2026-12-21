"""Two browser clients and local Postgres. Advance the search age without sleeping."""
import json, os, subprocess
from member_fixture import member_open
from playwright.sync_api import sync_playwright, expect

db=subprocess.Popen(['node','tests/match85.mjs','--browser'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
def call(obj):
    db.stdin.write(json.dumps(obj)+'\n')
    db.stdin.flush()
    return json.loads(db.stdout.readline())
seats={}
errors=[]
def route(player):
    def handle(r):
        url=r.request.url.split('?')[0]
        if r.request.method=='OPTIONS':
            data={}
        elif url.endswith(('academy-public','academy_match85')):
            payload=r.request.post_data_json
            if url.endswith('academy-public') and payload.get('op') not in ('lobby','queue','read','move'):
                # Chat and social have different RPCs, outside the local match fixture.
                return r.abort()
            data=call(dict(**payload,side=player))
            if payload.get('op')=='queue':seats[player]=data['id']
            if data.get('error'):errors.append(data['error'])
        else:
            return r.abort()
        r.fulfill(json=data,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'})
    return handle
try:
    assert db.stdout.readline().strip()=='ready'
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
        def player(index,width):
            a=b.new_page(viewport=dict(width=width,height=956),service_workers='block')
            a.set_default_timeout(9000)
            a.on("pageerror",lambda e:errors.append(str(e)))
            a.add_init_script("window.WebSocket=class{readyState=1;close(){}}")
            a.route('https://*.supabase.co/**',route(index))
            member_open(a,'http://127.0.0.1:8105/?go=online')
            expect(a.locator('#clockNote')).to_contain_text('400')
            a.evaluate("lobby85.choose(180,0)")
            return a
        higher=player(0,1440)
        lower=player(1,440)
        higher.click('#rated')
        expect(higher.locator('#searchRange85')).to_contain_text('12 seconds')
        lower.click('#casual')
        expect(lower.locator('#searchRange85')).to_contain_text('unrated')
        assert seats[0]!=seats[1]
        call(dict(op='elapsed',id=seats[0]))
        for tab in [lower,higher]:
            expect(tab.locator('#rules')).to_contain_text('Elo protected',timeout=18000)
            expect(tab.locator('#liveBoard .sq')).to_have_count(64)
            expect(tab.locator('#rules')).to_contain_text('3 min')
            assert tab.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        print('PASS 2300 rated request and 400 casual request at 3+0 match automatically and both display Elo protection')
        b.close()
finally:db.terminate()
