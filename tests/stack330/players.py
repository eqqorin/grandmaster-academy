"""Throwaway Supabase CLI stack only. No project URL, user list or password input."""
import concurrent.futures, json, os, pathlib, secrets, subprocess, sys, urllib.request, urllib.error
root=pathlib.Path(sys.argv[1])
local=json.loads(pathlib.Path('local.json').read_text())
api='http://127.0.0.1:54321'
if os.environ.get('GITHUB_ACTIONS')!='true' or local.get('API_URL')!=api:
    sys.exit('A fresh loopback Supabase CLI stack is required')
count=int(os.environ['PLAYERS'])
if count not in (100,500,1000):sys.exit('Invalid player count')
def sql(statement):
    # Connect only to the default CLI database port on this runner.
    return subprocess.check_output(['psql','-XqAtw','-h','127.0.0.1','-p','54322','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],
        input=statement,text=True,env={'PATH':os.environ['PATH'],'PGPASSWORD':'postgres'}).strip()
if len(sys.argv)>2:
    result=json.loads((root/'stack-results/summary.json').read_text())['metrics']
    rows=sql("""SELECT json_build_object('players',count(distinct owner),'rows',count(*),'keys',count(distinct event_key),
        'matches',count(*) filter(where body->>'title'=event_key and kind='puzzle' and body->>'solved'='true')) FROM gm.activity246""")
    (root/'stack-results/rows.json').write_text(rows)
    print(rows)
    r=json.loads(rows)
    if not (r['players']==count and r['keys']==r['rows']==r['matches']==result['successful_cycles']['passes']):
        sys.exit('Stored events did not match verified cycles')
    sys.exit(0)
if sql("select count(*) from auth.users")!='0':sys.exit('Expected an empty stack')
# Reuse only the application subset. Keep the actual Supabase auth schema, users and sessions.
base=(root/'tests/load330/fixture/schema.sql').read_text()
def part(a,b):
    i=base.index(a);return base[i:base.index(b,i)]
sql('BEGIN;\n'+part('CREATE SCHEMA academy;', 'CREATE TABLE auth.users(')+
    part('CREATE TABLE academy.dashboard_admins','CREATE OR REPLACE FUNCTION auth.uid()')+
    part('CREATE OR REPLACE FUNCTION gma_access.valid_user()', '-- 50k synthetic')+'COMMIT;')
sql((root/'database/poll330.sql').read_text())
sql("NOTIFY pgrst, 'reload schema';")
key=local.get('PUBLISHABLE_KEY') or local['ANON_KEY']
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),type('NoRedirect',(urllib.request.HTTPRedirectHandler,),{'redirect_request':lambda *a:None})())
def signup(i):
    payload=json.dumps(dict(email=f'player-{i}@example.com',password=secrets.token_urlsafe(28))).encode()
    req=urllib.request.Request(api+'/auth/v1/signup',payload,{'apikey':key,'Content-Type':'application/json'})
    try:
        with opener.open(req,timeout=30) as response: value=json.load(response)
    except urllib.error.HTTPError as exc:
        sys.exit('Local fixture signup failed, status '+str(exc.code))
    if 'access_token' not in value:sys.exit('Local stack did not issue a test session')
    return {'access_token':value['access_token']}
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as group:
    users=list(group.map(signup,range(count)))
pathlib.Path('players.json').write_text(json.dumps(users))
sql("insert into public.academy_progress(owner,payload) select id,'{}'::jsonb from auth.users; analyze public.academy_progress; analyze auth.sessions;")
if sql('select count(*) from public.academy_progress')!=str(count):sys.exit('Fixture count mismatch')
(root/'stack-results/plan.txt').write_text(sql("explain (costs off) select revision,modified,owner from public.academy_progress where owner='00000000-0000-4000-8000-000000000001'"))
print('Ready with',count,'local test sessions',flush=True)
