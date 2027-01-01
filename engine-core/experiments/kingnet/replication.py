"""Feed completed openings into fixed-node pairs while the remaining book is built."""
from argparse import Namespace
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys,time,json,chess.engine
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parents[1]/'scripts'))
from gauntlet import digest,suite,paired,summarize
work,parent=map(Path,sys.argv[1:])
ids=json.loads((here/'builds.json').read_text())
cfg=Namespace(binaries=[work/'net',parent],full_reference=False,limit=chess.engine.Limit(nodes=12000))
hashes=[digest(p) for p in cfg.binaries]
assert hashes==[ids['net'],ids['direct']]
book=work/'replication.pgn'
progress=work/'replication-progress.jsonl'
count=192
jobs=5
rows=[]
def emit(stream,row):print(json.dumps(row,separators=(',',':')),file=stream,flush=True)
with progress.open('x') as temp,ThreadPoolExecutor(jobs) as pool:
    futures=[]
    last=0
    while len(rows)<count:
        available=book.read_text().count(' *\n')
        if available>last:
            for start in suite(last,available-last,book):
                futures.append(pool.submit(paired,cfg,start))
            last=available
        while len(rows)<len(futures) and futures[len(rows)].done():
            row=futures[len(rows)].result()
            emit(temp,row)
            rows.append(row)
            if len(rows)%8==0: print(len(rows),summarize(rows),flush=True)
        time.sleep(1)
assert hashes==[digest(p) for p in cfg.binaries]
assert len(rows)==count and digest(book)==digest(here/'replication.pgn')
for row,(idx,b) in zip(rows,suite(0,count,book),strict=True):
    assert row['index']==idx and row['opening'].split()==[m.uci() for m in b.move_stack]
with (work/'net-replication.jsonl').open('x') as out:
    emit(out,dict(pairs=count,offset=0,jobs=jobs,nodes=12000,per_move_search=True,
        ms=None,full_reference=False,book_sha256=digest(book),engine_sha256=hashes))
    for row in rows: emit(out,row)
    emit(out,{'complete':True,**summarize(rows)})
