"""Post hoc test of the bishop capture in round five as White, with full game history."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
import chess.pgn
from focus import HERE, configure, digest, search


def measure(directory, reference):
    source = HERE.parent/'races/race-external.pgn'
    if (digest(source)!='69bd75f11b5e0463eb1e3e5a03b2247d7876e4cfac6d217ae900a8d477495eaf'
            or digest(reference) not in (HERE/'PLAN.md').read_text()):
        raise ValueError('Inputs changed')
    with source.open() as f:
        while game:=chess.pgn.read_game(f):
            if game.headers['Round']=='5' and game.headers['White'].startswith('gma-engine-'):
                break
    if not game or game.errors:
        raise ValueError('Missing game')
    moves = list(game.mainline_moves())
    keys = ['Bxh7','f5','Bxf5','Bxf3','gxf3','Qg5+','Bg4','Rxf3']
    b = game.board()
    for m in moves[:36]:
        b.push(m)
    if b.fen()!='r4r1k/1p2q1pp/p1n2p2/3p3b/Pb1P4/1P1B1N2/1BQ2PPP/2R2RK1 w - - 0 19':
        raise ValueError('Unexpected start')
    paths = [directory/'clean-uci',directory/'trial-uci',reference]
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=90))
                   for p in paths]
        for p in engines[:2]:
            configure(p)
        if configure(engines[2],True)!=json.loads((HERE.parent/'races/verified.json').read_text())['reference']:
            raise ValueError('Changed reference')
        initial = []
        for n in (600000,2400000,8000000):
            found = [search(p,b,n) for p in engines]
            if any(not 0<row['used']<=n for row in found[:2]):
                raise ValueError('Search limit')
            print(n,[(r['choice'],r['score']) for r in found],file=sys.stderr,flush=True)
            initial.append(found)
        moves_to_test = dict.fromkeys(['Bxh7','Qd1','Nh4',*[r['choice'] for rows in initial for r in rows]])
        forced = {m:search(engines[2],b,2400000,m) for m in moves_to_test}
        line=[]
        for j,key in enumerate(keys):
            if b.san(moves[36+j])!=key:
                raise ValueError('Unexpected continuation')
            b.push(moves[36+j])
            info = [search(p,b,600000) for p in engines]
            white = [r['score'] if b.turn else -r['score'] for r in info]
            line.append(dict(after=key,fen=b.fen(),white=white,analysis=info))
    return dict(engines=list(map(digest,paths)),source=digest(source),initial=initial,forced=forced,line=line)


if __name__=='__main__':
    print(json.dumps(measure(*map(Path,sys.argv[1:])),indent=2))
