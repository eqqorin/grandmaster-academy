"""Compare a UCI candidate with the move-15 defense from the move-one control."""
import argparse,json,sys
from pathlib import Path
import chess.engine
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here.parents[1]/'scripts'),str(here.parent/'initiative')]
from gauntlet import digest,configure
from review import analyze
from audit import require
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('engine',type=Path)
parser.add_argument('--require-defense',action='store_true')
args=parser.parse_args()
path=here/'start.jsonl'
require(digest(path)==json.loads((here/'standard.json').read_text())['log_sha256'])
game=json.loads(path.read_text().splitlines()[1])['game']
review=json.loads((here/'turns.json').read_text())[1]
moves=game['moves'].split()
b=chess.Board()
for tok in moves[:29]:b.push_uci(tok)
require(b.fen()==review['fen'] and b.turn==chess.BLACK and review['ply']==30)
require(moves[29:31]==['e5b2','d5d6'] and review['played']['move']==moves[29])
require(review['alternative']['move']=='d7d6' and review['gap']==488)
limit=game['search'][29][0]
require(limit==644160 and b.parse_uci('d7d6') in b.legal_moves)
exe=args.engine.resolve()
with chess.engine.SimpleEngine.popen_uci(str(exe),timeout=120) as engine:
    configure(engine)
    reply=analyze(engine,b,limit)
require(b.parse_uci(reply['move']) in b.legal_moves)
print(json.dumps(dict(binary=digest(exe),budget=limit,position=b.fen(),target='d7d6',
                      chosen=reply,matched=reply['move']=='d7d6'),indent=2))
if args.require_defense and reply['move']!='d7d6':
    sys.exit('The candidate missed the recorded reference defense 15...d6.')
