"""Synthetic SQL workload, disposable loopback postgres service only."""
import json
import math
import random
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from queue import Queue

ROOT = Path(__file__).parent
MIGRATION = Path('supabase/migrations/20261225041500_academy_workload.sql').read_text()
PSQL = ['psql', '-XqAtw', '-h', '127.0.0.1', '-p', '5432', '-U', 'postgres',
        '-d', 'workload', '-v', 'ON_ERROR_STOP=1']
POOL = 16


def sql(statement):
    return subprocess.check_output(PSQL, input=statement, text=True).strip()


def fixture(name):
    return (ROOT / (name + '.sql')).read_text()


def plans(stage):
    probes = {
        'academy.event117': 'host=ident(1)::text',
        'academy.pin112': 'author=ident(1)::text',
        'academy_shorts.publisher': 'uid=ident(1)',
        'academy.views240': 'test=1',
        'academy.welcome_messages111': 'recipient=ident(1)::text and sender=ident(2)::text',
        'gm.feedback': 'user_id=ident(1) and attempt_id=ident(1001)',
        'gm.recall258': 'card=1',
        'gma_access.results': "lesson='1'",
        'gma_access.tasks': "lesson='1'",
        'gma_next.adults265': 'reviewer=ident(1000)',
        'gma_next.family_exposures': "family='1'",
        'gma_next.league_entries265': 'pupil=ident(1)',
        'gma_next.transfer_checks': "family='1' and skill='fork'",
    }
    for table, predicate in probes.items():
        plan = json.loads(sql(f'explain (analyze,buffers,format json) select * from {table} where {predicate};'))[0]
        p = plan['Plan']
        print('LOOKUP', stage, table, p['Actual Rows'], p['Shared Hit Blocks'] + p['Shared Read Blocks'],
              plan['Execution Time'], p['Node Type'], p.get('Index Name', p.get('Plans', [{}])[0].get('Index Name')), flush=True)


def request(i, turn):
    u = f'ident({i})'
    game = f'ident({i - (i+1)%2})'
    claims = f"""set local role authenticated;
        select set_config('request.jwt.claims',jsonb_build_object('sub',{u},'session_id',{u},'aal','aal1')::text,true);"""
    # Server writes are modeled separately from client reads.
    mode = (i-1) % 20
    if mode < 8:
        if i % 2 != turn % 2:
            return f"update academy.games set moves=array_append(moves,'e2e4'),version=version+1,stamp=now() where id={game} returning version;"
        return f'select version,moves,stamp from academy.games where id={game};'
    if mode < 11:
        return claims + f'select revision,modified from public.academy_progress where owner={u};'
    if mode == 11:
        return f"update public.academy_progress set revision=revision+1,modified=now(),payload=jsonb_set(payload,'{{rev}}',to_jsonb(revision+1)) where owner={u} returning revision;"
    if mode < 14:
        return claims + f'select solved,elapsed_ms from gm.attempts where user_id={u} order by attempted_at desc,id desc limit 20;'
    if mode == 14:
        return f'insert into gm.attempts(id,user_id,puzzle_id,attempted_at,solved) values(gen_random_uuid(),{u},ident(1),now(),true) returning id;'
    if mode == 15:
        return claims + f'select advice from gm.feedback where user_id={u} order by created_at desc limit 5;'
    if mode == 16:
        return claims + f'select ply,uci from gm.game_moves where game_id={u} order by ply;'
    if mode == 17:
        return claims + f'select lesson, due from gma_access.tasks where link={u};'
    if mode == 18:
        return f'update gm.recall258 set tries=coalesce(tries,0)+1,due=now() where pupil={u} and card=1 returning due;'
    return f'update academy.presence set seen=now() where device={u}::text returning seen;'


def bench(stage, size, rounds=8):
    pool = Queue()
    for _ in range(POOL):
        p = subprocess.Popen(PSQL, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        p.stdin.write("set statement_timeout='4s';\nselect 1;\n")
        p.stdin.flush()
        assert p.stdout.readline().strip() == '1'
        pool.put(p)

    def run(i, turn, target):
        p = pool.get()
        try:
            p.stdin.write('begin;\n' + request(i, turn) + '\ncommit;\n\\echo complete\n')
            p.stdin.flush()
            count = 0
            for line in p.stdout:
                if line.strip() == 'complete':
                    if count <= int('set local role' in request(i, turn)):
                        raise RuntimeError('Missing result')
                    return 1000 * (time.monotonic() - target)
                count += 1
            raise RuntimeError('Database transaction failed')
        finally:
            pool.put(p)

    try:
        pending = []
        rng = random.Random(42)
        with ThreadPoolExecutor(POOL) as workers:
            start = time.monotonic()
            for turn in range(rounds):
                ids = list(range(1, size+1))
                rng.shuffle(ids)
                for k, i in enumerate(ids):
                    # Two-second cadence with a simultaneous 10% reconnect burst.
                    target = start + turn*2 + max(0, k/size - .1)*2
                    time.sleep(max(0, target-time.monotonic()))
                    pending.append(workers.submit(run, i, turn, target))
            times = sorted(job.result() for job in pending)
            duration = time.monotonic()-start
        print('PLAYERS', stage, size, 'transactions', len(times), 'errors 0',
              'tps', round(len(times)/duration, 1), 'ms p50 p95 p99 max',
              *[round(times[math.ceil(len(times)*q)-1], 2) for q in (.50, .95, .99, 1)], flush=True)
    finally:
        while not pool.empty():
            p = pool.get()
            p.stdin.close()
            p.wait(timeout=5)


assert sql("select current_database()='workload' and current_setting('server_version_num')::int/10000=17 and current_setting('plpgsql.check_asserts',true) is distinct from 'off';") == 't'
sql(fixture('schema'))
for block in sql(fixture('probes')).split('PROBE ')[1:]:
    name, plan = block.split('\n', 1)
    print('INDEX', name, name in plan, plan.splitlines()[0], flush=True)
sql(fixture('seed'))
for phase in ['before', 'after']:
    if phase == 'after':
        sql("truncate " + ",".join(line.split("(")[0].split()[-1] for line in fixture('schema').splitlines() if line.startswith('create table ')) + ";")
        sql(fixture('seed'))
        sql('begin;\n' + MIGRATION + '\ncommit;')
    sql(fixture('checks'))
    plans(phase)
    for players in (100, 500, 1000):
        bench(phase, players)

# Test alternative indexes separately so they never affect workload timing.
sql("""
CREATE INDEX ix_event117_host ON academy.event117 (host);
CREATE INDEX ix_pin112_author ON academy.pin112 (author);
CREATE INDEX ix_views240_test ON academy.views240 (test);
CREATE INDEX ix_welcome_messages111_recipient_sender ON academy.welcome_messages111 (recipient, sender);
CREATE INDEX ix_publisher_uid ON academy_shorts.publisher (uid);
CREATE INDEX ix_feedback_user_id_attempt_id ON gm.feedback (user_id, attempt_id);
""")
plans('alternatives')
print(sql("""
explain (analyze,buffers) select * from academy.views240 where test=3;
"""))
sql("""
begin;
insert into academy.wait_samples(matched,seconds) values(now(),60),(now(),60);
insert into academy.reactions113(actor_id,post) values('one',ident(1)),('two',ident(1));
insert into gma_access.history(actor,event) values(ident(1),'created'),(ident(1),'updated');
do $$ begin
  assert (select count(distinct row_id) from academy.wait_samples)=2;
  assert (select count(distinct row_id) from academy.reactions113)=2;
  assert (select count(distinct row_id) from gma_access.history)=2;
  begin
    insert into academy.reactions113(actor_id,post) values('one',ident(1));
    raise exception 'Lost reaction uniqueness';
  exception when unique_violation then null;
  end;
end $$;
rollback;
"""))
