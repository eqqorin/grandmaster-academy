"""Build a separate three-opening set and verify targeted rematches."""
import json,sys
from pathlib import Path
import chess.pgn
import verify as v
from audit import record,require
here=v.here
source=json.loads((here/'prev.json').read_text())
ids=json.loads((here/'builds.json').read_text())
ids['net']=json.loads((here.parent/'kingnet/builds.json').read_text())['net']
book=here/'rematches.pgn'
pgns=[]
for tag,name in [('context','quiescence'),('visit','continuation'),('pawnfilter','rookrace')]:
    r=source[tag]
    with (here.parent/name/'development.pgn').open() as stream:
        for _ in range(r['round']):
            g=chess.pgn.read_game(stream)
    require(not g.errors and int(g.headers['Round'])==r['round'] and abs(int(g.headers['WhiteCP']))<=35)
    require(len(list(g.mainline_moves()))==16)
    g.headers.update(Event='Crownforge selected rematches',OriginalRound=str(r['round']),
                     Round=str(len(pgns)+1),Study=tag)
    pgns.append(str(g))
record(book,'\n\n'.join(pgns)+'\n')
if len(sys.argv)>1:
    sf=Path(sys.argv[1])
    v.ids=ids
    v.book=book
    files=[]
    for model in ['direct','net','forcing']:
        tag='retry-'+model
        v.audit(tag,0,3,150,None,model,'reference')
        files.append(here/(tag+'.json'))
    proof=v.verify(sf,files,[book])
    require(proof['games']==18)
    record(here/'rematches.json',proof)
