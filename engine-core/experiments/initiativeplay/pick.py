"""Resolve the predeclared parent comparison and freeze the challenge executable."""
from pathlib import Path
import json,sys
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parents[1]/'scripts'))
from gauntlet import digest,summarize
v,rel,sf=map(Path,sys.argv[1:])
base=json.loads((here.parent/'kingnet/builds.json').read_text())
assert digest(sf)==base['reference'] and digest(rel)==base['direct']
ids=dict(reference=digest(sf),direct=digest(rel),suite=digest(here/'development.pgn'))
scores={}
for name,offset in [('activity',0),('forcing',52)]:
    ids[name]=digest(v/name)
    hdr,*rows,footer=map(json.loads,(v/(name+'-parent.jsonl')).read_text().splitlines())
    assert hdr['engine_sha256']==[ids[name],ids['direct']] and hdr['book_sha256']==ids['suite']
    assert hdr['nodes']==12000 and hdr['offset']==offset and hdr['pairs']==len(rows)==32
    assert footer=={'complete':True,**summarize(rows)}
    d=json.loads((here/(name+'-bank.json')).read_text())
    assert d['binary']==ids[name] and d['positions']==1279
    scores[name]=[footer['points'],d['correct']]
choice=max(scores,key=scores.get)
ids.update(selected=choice,challenge=ids[choice],screen=scores)
print(json.dumps(ids,indent=2))
