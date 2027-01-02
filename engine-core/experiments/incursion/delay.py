"""Review the sole mate-in-three flag from full game history, with no new games."""
from contextlib import ExitStack
from pathlib import Path
import json
import sys
import chess.pgn
from screen import search, configure, digest
from match import load


def recheck(d,default,reference):
    src = Path(__file__).resolve().parent
    pgn = src/'incursion-external.pgn'
    logged = load(src/'tactics.json')
    if digest(pgn)!=logged['source']:
        raise ValueError('Changed game source')
    (round_id,case), = [(row['round'],r) for row in logged['records'] for r in row['escapes'] if r['tracked']]
    with pgn.open() as f:
        while g:=chess.pgn.read_game(f):
            if g.headers['Round']==str(round_id) and g.headers['White'].startswith('gma-engine-'):
                break
    if not g or g.errors:
        raise ValueError('Missing game')
    b = g.board()
    moves = list(g.mainline_moves())
    for m in moves[:case['ply']-1]:
        b.push(m)
    if b.fen()!=case['fen'] or b.san(moves[case['ply']-1])!=case['actual']:
        raise ValueError('Position')
    choices = {b.san(m) for m in b.legal_moves}
    if choices!=set(dict(case['byMove'])):
        raise ValueError('Missing choices')
    raw = (src/'incursion-external.jsonl').read_text().splitlines()
    pair, = [p for p in map(json.loads,raw) if p.get('index')==round_id-1]
    game, = [r for r in pair['games'] if r['white']==0]
    nodes,depth = game['search'][case['ply']-17]
    paths = [default,d/'trial-uci',reference]
    hashes = list(map(digest,paths))
    if hashes!=load(src/'screen.json')['engines']:
        raise ValueError('Unexpected engines')
    with ExitStack() as stack:
        p = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(f.resolve()),timeout=90)) for f in paths]
        for side in p[:2]:
            configure(side)
        if configure(p[2],True)!=load(src/'verified.json')['reference']:
            raise ValueError('Reference settings')
        tests = [[search(player,b,n) for player in p[:2]] for n in (nodes,600000)]
        forced = {m:search(p[2],b,600000,m) for m in sorted(choices)}
    return dict(source=digest(pgn),engines=hashes,round=round_id,ply=case['ply'],
                fen=b.fen(),actual=case['actual'],nodes=nodes,depth=depth,retests=tests,forced=forced)


if __name__=='__main__':
    print(json.dumps(recheck(*map(Path,sys.argv[1:])),indent=2))
