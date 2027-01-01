"""Check switches on held-back positions, without selecting for losses."""
from trace import *
from gauntlet import suite
from ablate import modes
import os


def init(stack,sf,rel,probe):
    setup(stack,sf,rel)
    worker.engines=dict(release=worker.rel)
    for name in ['full_root','all_off']:
        worker.engines[name]=stack.enter_context(chess.engine.SimpleEngine.popen_uci(
            str(probe.resolve()),timeout=180,env=dict(os.environ,CF_PROBE=str(modes[name]))))


def compare(item):
    i,b=item
    picks={k:analyze(engine,b,60000) for k,engine in worker.engines.items()}
    ref=analyze(worker.sf,b,200000)
    moves=sorted({s['move'] for s in [ref,*picks.values()]})
    forced={mv:analyze(worker.sf,b,200000,b.parse_uci(mv)) for mv in moves}
    return dict(index=i,fen=b.fen(),picks=picks,reference=ref,forced=forced)


if __name__=='__main__':
    paths=list(map(Path,sys.argv[1:]))
    book=here/'development.pgn'
    require(list(map(digest,[*paths,book]))==[ids[k] for k in ('reference','direct','probe','suite')])
    with ExitStack() as stack, ThreadPoolExecutor(max_workers=2,initializer=init,initargs=(stack,*paths)) as pool:
        for row in pool.map(compare,suite(64,36,book)):
            print(json.dumps(row,separators=(',',':')),flush=True)
