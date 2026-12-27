"""Loopback-only HTTP adapter for two Academy routes. No PostgREST or Supavisor emulation beyond this contract."""
import asyncio
import json
import math
import os
import re
import signal
import sys
from time import perf_counter
import psycopg2
from psycopg2.extras import Json

PORT = 57146
POOL = 12
KEY = os.environ["FIXTURE_KEY"]
assert re.fullmatch(r"fixture-[0-9a-f]{32}", KEY)
assert os.environ['PGHOST']=='127.0.0.1' and os.environ['PGPORT']=='59761'
assert os.environ['PGDATABASE']=='postgres'
fault = os.environ.get("FIXTURE_FAULT", "")
sql_get = """SELECT coalesce(json_agg(p),'[]') FROM
 (SELECT revision,modified,owner FROM public.academy_progress WHERE owner=%s) AS p"""
sql_rpc = "SELECT public.academy_sync246(%s,%s::jsonb)"
waits, durations = [], []
stats = dict(peak_in_use=0, waiting_events=0, pool_timeouts=0, rollback_errors=0,
             successful_queries=0, connections=POOL)
pool = asyncio.Queue()
async def ready(conn):
    loop = asyncio.get_running_loop()
    while True:
        state = conn.poll()
        if state == psycopg2.extensions.POLL_OK:
            return
        fd = conn.fileno()
        if state == psycopg2.extensions.POLL_READ:
            add, remove = loop.add_reader, loop.remove_reader
        elif state == psycopg2.extensions.POLL_WRITE:
            add, remove = loop.add_writer, loop.remove_writer
        else: raise RuntimeError("Unexpected database connection state")
        future = loop.create_future()
        def notify():
            if not future.done(): future.set_result(None)
        add(fd,notify)
        try: await future
        finally: remove(fd)

async def query(conn, owner, op, args):
    claims = dict(sub=owner, session_id="1" + owner[1:], role="authenticated", aal="aal1")
    # One simple-query message forms an implicit transaction. Both settings are local
    # to this message. The final statement provides the only result read by the client.
    stmt = ("SET LOCAL ROLE authenticated; SET LOCAL statement_timeout='4s'; "
            "SELECT set_config('request.jwt.claims',%s,true); ")
    params = (json.dumps(claims),)
    if op == "get": stmt, params = stmt + sql_get, params + (owner,)
    elif op == "poll":
        stmt += "SELECT public.academy_poll330(%s::uuid,%s::bigint)"
        params += (owner,args["after_seq"])
    elif op == "role_check":
        stmt += "SELECT current_user, row_security_active('public.academy_progress'), auth.uid()"
    else: stmt, params = stmt + sql_rpc, params + (op, Json(args))
    with conn.cursor() as cur:
        cur.execute(stmt,params)
        await ready(conn)
        return cur.fetchone()

async def dispatch(method, path, headers, body):
    actor = re.fullmatch(r"Bearer fixture-([1-9][0-9]{0,2}|1000)", headers.get("authorization",""))
    if not actor or int(actor[1]) > 1000 or headers.get("apikey") != KEY:
        return 401, {}
    owner = f"00000000-0000-4000-8000-{int(actor[1]):012d}"
    if method == 'GET' and path == '/rest/v1/academy_progress?select=revision,modified,owner&owner=eq.' + owner:
        op, args = "get", {}
    elif method == 'POST' and path == '/rest/v1/rpc/academy_poll330':
        op, args = 'poll', json.loads(body)
        if args.get('player') != owner or type(args.get('after_seq')) is not int: return 400, {}
    elif method == 'POST' and path == '/rest/v1/rpc/academy_sync246':
        msg = json.loads(body)
        op, args = msg['op'], msg['args']
        if op not in ('puzzle','pull') or args.get("owner") != owner:
            return 400, {}
    else:
        return 404, {}
    if fault == "empty" and op == "get": return 200, []
    if op == 'puzzle':
        if fault == 'conflict': return 409, {"code":"23505"}
        if fault == 'timeout': return 504, {"code":"PGRST003"}
        if fault == 'bad_ack': return 200, {"ack":"incorrect"}
        if fault == 'no_save': return 200, {"ack":args["key"]}
        if fault == 'limit': return 429, {}
    started = perf_counter()
    if pool.empty(): stats['waiting_events'] += 1
    try:
        conn = await asyncio.wait_for(pool.get(),timeout=0.75)
    except asyncio.TimeoutError:
        stats['pool_timeouts'] += 1
        return 504, {"code":"PGRST003"}
    acquired = perf_counter()
    waits.append((acquired-started)*1000)
    stats['peak_in_use'] = max(stats['peak_in_use'], POOL - pool.qsize())
    try:
        result = (await query(conn,owner,op,args))[0]
        stats['successful_queries'] += 1
        return 200,result
    except psycopg2.Error as ex:
        stats['rollback_errors'] += 1
        print("Database error",ex.pgcode,ex.diag.message_primary,file=sys.stderr,flush=True)
        return 500, {"code": ex.pgcode}
    finally:
        durations.append((perf_counter()-acquired)*1000)
        pool.put_nowait(conn)

async def handle(reader, writer):
    stats['http_connections'] = stats.get('http_connections',0) + 1
    try:
        while True:
            raw = await asyncio.wait_for(reader.readuntil(b'\r\n\r\n'),15)
            lines = raw.decode("ascii").split('\r\n')
            method, path, version = lines[0].split(' ')
            headers = {k.lower(): v.strip() for k,v in (line.split(':',1) for line in lines[1:] if line)}
            size = int(headers.get("content-length",0))
            if version != 'HTTP/1.1' or headers.get('host') != f'127.0.0.1:{PORT}' or not 0 <= size <= 8192: break
            if 'transfer-encoding' in headers: break
            body = await asyncio.wait_for(reader.readexactly(size), 5) if size else b''
            status,value = await dispatch(method,path,headers,body)
            payload = json.dumps(value,separators=(',',':')).encode()
            writer.write((f"HTTP/1.1 {status} Response\r\nContent-Type: application/json\r\n"
                          f"Content-Length: {len(payload)}\r\nCache-Control: no-store\r\n\r\n").encode()+payload)
            await writer.drain()
            if headers.get("connection","").lower()=='close':break
    except (ValueError, KeyError, asyncio.IncompleteReadError, TimeoutError, ConnectionError):
        pass
    finally:
        writer.close()

def distribution(data):
    data = sorted(data)
    if not data: return {}
    return {label:round(data[math.ceil(len(data)*p)-1],5) for label,p in (("p95",.95),("p99",.99),("max",1))}

async def main():
    stop = asyncio.Event()
    asyncio.get_running_loop().add_signal_handler(signal.SIGTERM,stop.set)
    for _ in range(POOL):
        conn = psycopg2.connect("", async_=True, application_name="academy-fixture")
        await ready(conn)
        sample = "00000000-0000-4000-8000-000000000001"
        role, active, uid = await query(conn,sample,"role_check",{})
        if (role, active, str(uid)) != ("authenticated", True, sample):
            raise RuntimeError("Invalid transaction context")
        with conn.cursor() as cur:
            cur.execute("SELECT current_user = session_user, auth.uid() IS NULL")
            await ready(conn)
            if cur.fetchone() != (True,True):
                raise RuntimeError("Transaction settings were retained")
        pool.put_nowait(conn)
    server = await asyncio.start_server(handle, "127.0.0.1", PORT,backlog=1024)
    async with server:
        print("READY",flush=True)
        await stop.wait()
    stats['acquire_ms'] = distribution(waits)
    stats['transaction_ms'] = distribution(durations)
    while not pool.empty(): pool.get_nowait().close()
    with open(sys.argv[1],"w") as out: json.dump(stats,out,indent=2)
asyncio.run(main())
