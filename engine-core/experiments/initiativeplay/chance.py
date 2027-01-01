"""Compare moves at a historical opportunity without counting a new game."""
from pathlib import Path
import sys,json,chess.engine
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here.parent/'initiative'),str(here.parents[1]/'scripts')]
from gauntlet import digest,configure
from review import analyze
def position(work):
    old=json.loads((here/'prev.json').read_text())['pawnfilter']
    p=work/'sibling/pawnfilter.jsonl'
    assert digest(p.with_suffix('.pgn'))==old['source']
    row=next(r for r in map(json.loads,p.read_text().splitlines()) if r.get('index')==192)
    g=next(g for g in row['games'] if g['white']==0)
    b=chess.Board()
    for t in (row['opening']+' '+g['moves']).split()[:62]:b.push_uci(t)
    assert b.fen()==old['checks'][0]['fen']
    return b,g['search'][46][0]
if __name__=='__main__':
    work=Path(sys.argv[1])
    b,n=position(work)
    records=[]
    for path in map(Path,sys.argv[2:]):
        ref=digest(path)==json.loads((here/'prev.json').read_text())['pawnfilter']['hashes'][1]
        with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120) as e:
            configure(e,ref)
            if ref:
                tests=[analyze(e,b,3000000,b.parse_uci(m)) for m in ['b4a4','b4b6']]
                tests.append(analyze(e,b,3000000))
            else:
                tests=[analyze(e,b,limit) for limit in [12000,n,300000,1200000]]
            records.append(dict(sha=digest(path),original_nodes=n,results=tests))
    print(json.dumps(records,indent=2))
