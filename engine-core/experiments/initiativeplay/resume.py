"""Separate diagnostic continuations from move 32 of an archived draw. No match credit."""
from contextlib import ExitStack
from pathlib import Path
import sys,json,chess.engine,chess.pgn
from chance import position,here,analyze
from gauntlet import configure,digest,play
work,rel,sf=map(Path,sys.argv[1:4])
ms=int(sys.argv[4])
root,_=position(work)
ids=json.loads((here.parent/'kingnet/builds.json').read_text())
name=sys.argv[5] if len(sys.argv)>5 else 'direct'
assert name in ('direct','forcing')
if name=='forcing': ids['direct']=json.loads((here/'forcing-root.json').read_text())['binary']
assert digest(rel)==ids['direct'] and digest(sf)==ids['reference'] and ms in (150,500)
proof=json.loads((here.parent/'kingnet/verified.json').read_text())['reference']
for side in (0,1):
    with ExitStack() as stack:
        players=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p),timeout=120)) for p in [rel,sf]]
        configure(players[0])
        assert configure(players[1],True)==proof
        result=play(players,root,side,chess.engine.Limit(time=ms/1000))
        print(json.dumps(dict(candidate=ids['direct'],opponent=ids['reference'],reference=proof,
             start=root.fen(),moves_before=62,ms=ms,diagnostic_only=True,game=result),separators=(',',':')),flush=True)
