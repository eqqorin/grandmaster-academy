"""Check the two normal start games independently of the fixed opening suite."""
from collections import Counter
import chess
import sys
import json
from start import require, here, digest
from archive_match import replay
sys.path.insert(0,str(here.parent/'initiative'))
from audit import record
hashes=json.loads((here/{'guard':'guard-builds.json','tempo':'tempo/builds.json'}.get(sys.argv[1],'builds.json')).read_text())

from measure import clock

model=sys.argv[1]
extra=sys.argv[2:]==['longer']
require(not sys.argv[2:] or (extra and model=='guard'))
folder=here/'tempo' if model=='tempo' else here/'longer' if extra else here
ms=3000 if extra else 1000
settings=json.loads((here.parent/'initiative/verified.json').read_text())['reference']
path=folder/(model+'-start.jsonl')
entries=list(map(json.loads,path.read_text().splitlines()))
ids=[hashes[model],hashes['reference']]
require(len(entries)==2)
records=[]
games=[]
for i,row in enumerate(entries):
    g=row['game']
    require(row['reference']==settings and row['ms']==ms and row['hashes']==ids)
    require(row['engines'][0].startswith('gma-engine-') and g['white']==i)
    h=dict(engine_sha256=ids,ms=ms,nodes=None,full_reference=True,jobs=1)
    p=replay(h,dict(index=i,**row),g,chess.Board())
    require(p.count('[OpeningPlies "16"]')==1)
    records.append(p.replace('[OpeningPlies "16"]','[OpeningPlies "0"]'))
    games.append(g)
pgn=folder/(model+'-start.pgn')
record(pgn,'\n\n'.join(records)+'\n')
results=Counter(g['score'] for g in games)
record(folder/(model+'-standard.json'),dict(log_sha256=digest(path),pgn_sha256=digest(pgn),wins=results[1],
                                draws=results[0.5],losses=results[0],clocks=clock(games)))
