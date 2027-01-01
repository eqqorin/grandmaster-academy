"""Select positions before play; judge each distinct candidate move independently."""
from contextlib import ExitStack
from pathlib import Path
import sys,json,chess.engine
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here.parent/'initiative'),str(here.parents[1]/'scripts')]
from review import analyze
from gauntlet import configure,digest,suite
book=here/'development.pgn'
with ExitStack() as stack:
    engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(Path(p).resolve()),timeout=180)) for p in sys.argv[1:]]
    sf,*players=engines
    assert configure(sf,True)==json.loads((here.parent/'exchanges/verified.json').read_text())['reference']
    for e in players: configure(e)
    print(json.dumps(dict(hashes=[digest(Path(p)) for p in sys.argv[1:]],book=digest(book))),flush=True)
    for i,b in suite(0,32,book):
        picks=[analyze(e,b,60000) for e in players]
        best=analyze(sf,b,200000)
        forced={m:analyze(sf,b,200000,b.parse_uci(m)) for m in sorted({v['move'] for v in [*picks,best]})}
        print(json.dumps(dict(index=i,fen=b.fen(),picks=picks,reference=best,forced=forced),separators=(',',':')),flush=True)
