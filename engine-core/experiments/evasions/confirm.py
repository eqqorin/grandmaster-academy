"""Deepen the drawing game's first major disagreement with the pin baseline."""
import sys
from pathlib import Path
import chess.engine
import json
from verify import digest, hashes, here, require
from review import configure, analyze
with chess.engine.SimpleEngine.popen_uci(str(Path(sys.argv[1]).resolve()),timeout=120) as engine:
    require(digest(Path(sys.argv[1]))==hashes['reference'])
    pair=json.loads((here/'pins-external.jsonl').read_text().splitlines()[1])
    require(configure(engine,True)==pair['reference'])
    game=next(g for g in pair['games'] if g['white']==0)
    b=chess.Board()
    for m in (pair['opening']+' '+game['moves']).split()[:24]:
        b.push_uci(m)
    choice=json.loads((here/'draw.json').read_text())['decisions'][4]
    require(choice['ply']==25 and choice['choices']['pins']=='Nd3')
    check={s:analyze(engine,b,1000000,b.parse_san(s)) for s in sorted(choice['scores'])}
    print(json.dumps(dict(fen=b.fen(),free=analyze(engine,b,1000000),forced=check),indent=2))
