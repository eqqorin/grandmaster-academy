"""Compare exact puzzle solutions under the same nominal node ceiling."""
from pathlib import Path
import sys,json,chess.engine
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parents[1]/"scripts"))
from gauntlet import digest
def require(ok):
    if not ok: raise ValueError("invalid response")
from statistics import median

def run(path,tag,limit):
    bank=here.parents[2]/'assets/problems.json'
    positions={p[1]:p for p in json.loads(bank.read_text()) if p[4]!='mateIn1'}
    require(len(positions)==1279)
    hit=[]
    counts=[]
    depths=[]
    with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120) as engine:
        for k,fen,solution,*_ in positions.values():
            b=chess.Board(fen)
            r=engine.analyse(b,chess.engine.Limit(nodes=limit),game=object())
            require(r['nodes']>0 and r['depth']>0 and r['pv'][0] in b.legal_moves)
            if r['pv'][0].uci()==solution[0]:
                hit.append(k)
            counts.append(r['nodes'])
            depths.append(r['depth'])
    return dict(binary=digest(path),bank=digest(bank),positions=len(positions),requested_nodes=limit,
                median_nodes=median(counts),max_nodes=max(counts),median_depth=median(depths),
                correct=len(hit),hits=hit)

if __name__=='__main__':
    print(json.dumps(run(Path(sys.argv[1]),sys.argv[2],int(sys.argv[3]) if len(sys.argv)>3 else 10000),separators=(',',':')))
