"""Replay two real decisions in the new draw without any forced moves for Crownforge."""
from pathlib import Path
import sys,json,chess.engine
from chance import here,digest,configure,analyze
ids=json.loads((here/'builds.json').read_text())
ids['net']=json.loads((here.parent/'kingnet/builds.json').read_text())['net']
ids['select']=json.loads((here/'select-ids.json').read_text())['select']
def load(ply):
    path=here/'second-b.jsonl'
    proof=json.loads((here/'second-b.json').read_text())['second-b']
    assert digest(path)==proof['log_sha256'] and proof['requested_ms']==1000
    _,r,_=map(json.loads,path.read_text().splitlines())
    g=next(g for g in r['games'] if not g['white'])
    assert g['score']==.5 and g['termination']=='FIFTY_MOVES'
    b=chess.Board()
    for m in (r['opening']+' '+g['moves']).split()[:ply]:b.push_uci(m)
    assert b.ply()==ply
    return b,g,r['reference']
def run(model,path):
    assert digest(path)==ids[model]
    out=[]
    with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120) as e:
        settings=configure(e,model=='reference')
        for turn in [41,43]:
            ply=2*turn-2
            b,g,ref=load(ply)
            old=json.loads((here/'draw.json').read_text())[turn-9]
            assert old['fen']==b.fen() and old['turn']==turn
            n=g['search'][ply-16][0]
            original=g['moves'].split()[ply-16]
            if model=='reference':
                assert settings==ref
                moves=[old['deep_best']['move'],original]
                checks=[analyze(e,b,5000000,b.parse_uci(m)) for m in moves]
                checks.append(analyze(e,b,5000000))
            else:
                checks=[analyze(e,b,limit) for limit in [n,1200000,4000000]]
            out.append(dict(turn=turn,fen=b.fen(),played=original,budget=n,results=checks))
    return out
if __name__=='__main__':
    results={}
    for tag,binpath in zip(sys.argv[1::2],sys.argv[2::2],strict=True):
        results[tag]=run(tag,Path(binpath))
    print(json.dumps(results,indent=2))
