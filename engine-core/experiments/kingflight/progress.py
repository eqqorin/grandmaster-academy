"""Sample the candidate's position at four common decision points, after the games."""
import statistics
from start import here, configure, digest, chess, sys, json, Path
sys.path.insert(0,str(here.parent/'initiative'))
from review import analyze
ids=json.loads((here/'builds.json').read_text())
turns=[9,13,17,21]
def samples(e,tag,row,g):
    b=chess.Board()
    for t in row['opening'].split():b.push_uci(t)
    items=[]
    for i,t in enumerate(g['moves'].split()):
        if i%2==g['white'] and b.fullmove_number in turns:
            ref=analyze(e,b,60000)
            items.append(dict(turn=b.fullmove_number,fen=b.fen(),played=b.san(b.parse_uci(t)),ref=ref))
        b.push_uci(t)
    assert b.is_game_over(claim_draw=True)
    return dict(tag=tag,index=row['index'],white=not g['white'],result=g['score'],items=items)

def run(path,tag):
    assert tag in ['fast','long','second'] and digest(path)==ids['reference']
    with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=180) as e:
        settings=configure(e,True)
        for i in range(8 if tag=='second' else 4):
            key='king-'+tag+'-'+str(i)
            h,*rows,f=map(json.loads,(here/(key+'.jsonl')).read_text().splitlines())
            assert f['complete'] and len(rows)==2 and h['engine_sha256']==[ids['king'],ids['reference']]
            for row in rows:
                assert row['reference']==settings and len(row['games'])==2
                for g in row['games']:
                    print(json.dumps(samples(e,key,row,g)),flush=True)

def report():
    out={}
    for tag,count in [('fast',16),('long',16),('second',32)]:
        rows=json.loads((here/('sample-'+tag+'.json')).read_text())
        assert len(rows)==count and len({(r['index'],r['white']) for r in rows})==count
        out[tag]={}
        for t in turns:
            scores=[s['ref']['score'] for r in rows for s in r['items'] if s['turn']==t]
            out[tag][t]=dict(active=len(scores),median=statistics.median(scores),peak=max(scores),
                down_150=sum(x<=-150 for x in scores),up_100=sum(x>=100 for x in scores))
    print(json.dumps(out,indent=2))
if __name__=='__main__':
    if len(sys.argv)==1:report()
    else:run(Path(sys.argv[1]),sys.argv[2])
