"""Audit the post-draw experiment independently of the first two candidates."""
from pathlib import Path
import sys,json
import verify as v
from audit import record,require
here=v.here
sf,work=map(Path,sys.argv[1:])
ids=json.loads((here/'builds.json').read_text())
trial=json.loads((here/'select-ids.json').read_text())
ids['select']=trial['select']
v.ids=ids
v.check_inputs(work)
book=here/'selective.pgn'
require(v.digest(book)==trial['book'] and v.digest(sf)==ids['reference'])
v.audit('selective-retry',159,1,1000,None,'select','reference')
repeat=v.verify(sf,[here/'selective-retry.json'],[v.book])
require(repeat['games']==2)
v.book=book
files=[]
for i,tag in enumerate(['selective-a','selective-b','selective-c','selective-d']):
    v.audit(tag,i,1,500,None,'select','reference')
    files.append(here/(tag+'.json'))
fresh=v.verify(sf,files,[book])
require(fresh['games']==8)
record(here/'select-proof.json',dict(fresh=fresh,round160=repeat))
