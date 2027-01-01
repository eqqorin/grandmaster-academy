"""Separate diagnostic continuations from move 41 of round 160. No match credit."""
from contextlib import ExitStack
from pathlib import Path
import sys,json,chess.engine,chess.pgn
from chance import position,here,analyze
from gauntlet import configure,digest,play
from race import load,ids
name=sys.argv[1]
assert name in ('activity','forcing')
rel,sf=map(Path,sys.argv[2:])
ms=1000
root,_,proof=load(80)
assert digest(rel)==ids[name] and digest(sf)==ids['reference']
for side in (0,1):
    with ExitStack() as stack:
        players=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p),timeout=120)) for p in [rel,sf]]
        configure(players[0])
        assert configure(players[1],True)==proof
        result=play(players,root,side,chess.engine.Limit(time=ms/1000))
        print(json.dumps(dict(candidate=ids[name],opponent=ids['reference'],reference=proof,
             start=root.fen(),moves_before=80,ms=ms,diagnostic_only=True,game=result),separators=(',',':')),flush=True)
