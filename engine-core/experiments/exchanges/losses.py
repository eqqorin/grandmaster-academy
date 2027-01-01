"""Screen each of build 368's reference losses using the existing review protocol."""
import sys, json, chess.engine, chess.pgn
from contextlib import ExitStack
from concurrent.futures import ThreadPoolExecutor
from threading import local
from pathlib import Path
from verify import require, here, hashes, digest
from review import scan, configure, analyze

worker=local()


def start(stack,paths,settings):
    worker.sf,worker.direct=[stack.enter_context(
        chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=180)) for p in paths]
    require(configure(worker.sf, True)==settings)


def check(task):
    tag,game,record=task
    r=scan(worker.sf,game)
    idx=r['selected']['ply']-17
    nodes,depth=record['search'][idx]
    b=game.board()
    for m in list(game.mainline_moves())[:16+idx]:
        b.push(m)
    require(b.fen()==r['fen'] and b.turn==(record['white']==0))
    require(record['moves'].split()[idx]==b.parse_san(r['selected']['played']).uci())
    require(nodes>0)
    choices=[analyze(worker.direct,b,nodes*scale) for scale in (1,4)]
    return dict(match=tag,budget=nodes,depth=depth,choices=choices,**r)


if __name__=='__main__':
    paths=list(map(Path,sys.argv[1:]))
    require(list(map(digest,paths))==[hashes['reference'],hashes['direct']])
    tasks=[]
    for tag in ('direct-external','direct-longer'):
        pgn=here/(tag+'.pgn')
        log=here/(tag+'.jsonl')
        details=json.loads((here/(tag+'.json')).read_text())[tag]
        require(digest(log)==details['log_sha256'] and digest(pgn)==details['pgn_sha256'])
        rows=list(map(json.loads,log.read_text().splitlines()))[1:-1]
        with pgn.open() as stream:
            for row in rows:
                for rec in row['games']:
                    g=chess.pgn.read_game(stream)
                    require(g and not g.errors and g.headers['Round']==str(row['index']+1))
                    require(g.headers['White' if rec['white']==0 else 'Black'].endswith('('+hashes['direct'][:12]+')'))
                    require(rec['score']==0)
                    tasks.append((tag,g,rec))
            require(chess.pgn.read_game(stream) is None)
    require(len(tasks)==24)
    with ExitStack() as stack, ThreadPoolExecutor(max_workers=3, initializer=start,
            initargs=(stack,paths,details['reference'])) as pool:
        out=[]
        for row in pool.map(check,tasks):
            print(row['round'],row['side'],row['gap'],file=sys.stderr,flush=True)
            out.append(row)
    print(json.dumps(out,indent=2))
