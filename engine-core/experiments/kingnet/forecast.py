"""Inspect the end of the actual move-15 principal variation from Black's perspective."""
import json,sys,re,chess.engine
from pathlib import Path
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here.parents[1]/'scripts'),str(here.parent/'initiative')]
from gauntlet import configure,digest
from review import analyze
from audit import require
def read(name): return json.loads((here/name).read_text())
sf=Path(sys.argv[1])
require(digest(sf)==read('builds.json')['reference'])
moves=json.loads((here/'start.jsonl').read_text().splitlines()[1])['game']['moves'].split()
b=chess.Board()
for tok in moves[:29]:b.push_uci(tok)
reg=read('regression.json')
require(b.fen()==reg['position'] and reg['binary']==read('builds.json')['net'])
line=reg['chosen']['line']
tokens=re.sub(r'\d+\.(?:\.\.)?', '',line).split()
for i,san in enumerate(tokens):
    move=b.parse_san(san)
    if i<11:
        require(move.uci()==moves[29+i])
    else:
        require(i==11 and move.uci()!=moves[29+i])
        actual=b.copy()
        actual.push_uci(moves[29+i])
    b.push(move)
require(b.turn==chess.BLACK and len(tokens)==12)
with chess.engine.SimpleEngine.popen_uci(str(sf.resolve()),timeout=120) as engine:
    require(configure(engine,True)==read('verified.json')['reference'])
    result=analyze(engine,b,1500000)
    played=analyze(engine,actual,1500000)
print(json.dumps(dict(forecast=line,matched_plies=11,actual_last=moves[40],actual_fen=actual.fen(),actual_black=played,expected_cp=reg['chosen']['score'],
    forced_root_cp=read('turns.json')[1]['played']['score'],fen=b.fen(),leaf_black=result),indent=2))
