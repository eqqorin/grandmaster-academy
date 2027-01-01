"""Re-search actual continuations to find where a missed threat becomes visible."""
from start import here,Path,sys,chess,json,configure,digest
from contextlib import ExitStack
sys.path.insert(0,str(here.parent/'initiative'))
from review import analyze
from concurrent.futures import ProcessPoolExecutor

def run(job):
    path,ref,item,record,steps=job
    b=chess.Board()
    tokens=record['game']['moves'].split()
    first=(item['selected']['turn']-1)*2+int(not item['white'])
    for t in tokens[:first]:b.push_uci(t)
    assert b.fen()==item['fen']
    for t in tokens[first:first+steps]:b.push_uci(t)
    side=1 if b.turn==item['white'] else -1
    with ExitStack() as stack:
        us,sf=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=120)) for p in (path,ref)]
        configure(us)
        settings=configure(sf,True)
        assert settings==record['reference']
        attempts=[analyze(us,b,n) for n in [item['nodes'],4*item['nodes'],3200000]]
        deep=analyze(sf,b,350000)
    for r in attempts+[deep]:
        r['crown_cp']=side*r['score']
    return dict(crown_white=item['white'],ply_after=steps,fen=b.fen(),actual=b.san(b.parse_uci(tokens[first+steps])),
                crownforge=attempts,reference=deep)

if __name__=='__main__':
    path,ref=map(Path,sys.argv[1:])
    ids=json.loads((here/'builds.json').read_text())
    assert digest(path)==ids['finish'] and digest(ref)==ids['reference']
    items=[r for r in map(json.loads,(here/'opening.jsonl').read_text().splitlines()) if r['rechecked_gap']>=100]
    jobs=[]
    for item in items:
        source=here/(item['trial']+'-start.jsonl')
        record=next(r for r in map(json.loads,source.read_text().splitlines()) if r['game']['white']!=item['white'])
        jobs.extend((path,ref,item,record,j) for j in range(7))
    with ProcessPoolExecutor(max_workers=4) as pool:
        for row in pool.map(run,jobs):print(json.dumps(row),flush=True)
