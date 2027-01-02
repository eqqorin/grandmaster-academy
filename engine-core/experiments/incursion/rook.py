"""Evaluate the alternate bishop-example move absent from the earlier forced set."""
from screen import S, configure, digest, search
from pathlib import Path
import chess.engine
import chess.pgn
import json
import sys

d,reference=map(Path,sys.argv[1:])
focus=json.loads((S/'focus.json').read_text())
case,=[g for g in focus['games'] if g['round']=='5' and g['side']=='w']
old=json.loads((S/'bishop.json').read_text())
pgn=S.parent/'races/race-external.pgn'
if (digest(reference)!=old['engines'][-1] or digest(pgn)!=old['source']
        or 'Rfd1' in old['forced']):
    raise ValueError('Unexpected inputs')
with pgn.open() as f:
    while g:=chess.pgn.read_game(f):
        if g.headers['Round']=='5' and g.headers['White'].startswith('gma-engine-'):
            break
    b=g.board()
    for m in list(g.mainline_moves())[:36]:
        b.push(m)
if b.fen()!=case['fen']:
    raise ValueError('Position')
with chess.engine.SimpleEngine.popen_uci(str(reference.resolve()),timeout=90) as p:
    if configure(p,True)!=json.loads((S/'verified.json').read_text())['reference']:
        raise ValueError('Reference')
    result=search(p,b,2400000,'Rfd1')
print(json.dumps(dict(previous=digest(S/'bishop.json'),engine=digest(reference),
                      fen=b.fen(),trial=digest(d/'trial-uci'),extra=result),indent=2))
