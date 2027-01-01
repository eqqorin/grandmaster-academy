"""Verify the separate selected continuations with their original repetition history."""
from collections import Counter
from pathlib import Path
import json,sys
from start import require,here,digest
from measure import clock
from archive_match import replay
from chance import position
from audit import record
from race import load
b=load(80)[0] if 'race' in sys.argv else position(Path(sys.argv[1]))[0]
race=b.ply()==80
require(race or b.ply()==62)
hashes=json.loads((here/'builds.json').read_text())
settings=json.loads((here.parent/'initiative/verified.json').read_text())['reference']
results={}
for model,prefix in ([('activity','activity-'),('forcing','forcing-')] if race else [('direct',''),('forcing','forcing-')]):
    for ms in ([1000] if race else [150,500]):
        tag=prefix+'continue-'+str(ms)
        path=here/(tag+'.jsonl')
        entries=list(map(json.loads,path.read_text().splitlines()))
        require(len(entries)==2)
        ids=[hashes[model],hashes['reference']]
        records=[]
        games=[]
        for i,row in enumerate(entries):
            g=row['game']
            require(row['reference']==settings and row['ms']==ms and g['white']==i)
            require(row['diagnostic_only'] and row['start']==b.fen() and row['moves_before']==b.ply())
            require([row['candidate'],row['opponent']]==ids)
            h=dict(engine_sha256=ids,ms=ms,nodes=None,full_reference=True,jobs=1)
            pair=dict(index=i,engines=['gma-engine-v1.1-smp-tb','Stockfish 19'],reference=settings)
            p=replay(h,pair,g,b)
            require(p.count('[OpeningPlies "16"]')==1)
            records.append(p.replace('[OpeningPlies "16"]',f'[OpeningPlies "{b.ply()}"]').replace(
                           'Crownforge research',f'Crownforge move-{b.fullmove_number} diagnostic only'))
            games.append(g)
        pgn=path.with_suffix('.pgn')
        record(pgn,'\n\n'.join(records)+'\n')
        cnt=Counter(g['score'] for g in games)
        results[tag]=dict(model=model,ms=ms,history=' '.join(m.uci() for m in b.move_stack),
                          log_sha256=digest(path),pgn_sha256=digest(pgn),wins=cnt[1],draws=cnt[.5],
                          losses=cnt[0],clocks=clock(games))
record(here/('finish.json' if race else 'diagnostic.json'),results)
