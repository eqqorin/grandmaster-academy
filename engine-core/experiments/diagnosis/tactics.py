"""Compare exact puzzle solutions under the same nominal node ceiling."""
from trace import *
from statistics import median

def run(path,tag):
    require(digest(path)==ids[tag])
    bank=here.parents[2]/'assets/problems.json'
    positions={p[1]:p for p in json.loads(bank.read_text()) if p[4]!='mateIn1'}
    require(len(positions)==1279)
    hit=[]
    counts=[]
    depths=[]
    with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120) as engine:
        if tag=='reference':
            require(configure(engine,True)==proof)
        for k,fen,solution,*_ in positions.values():
            b=chess.Board(fen)
            r=engine.analyse(b,chess.engine.Limit(nodes=10000),game=object())
            require(r['nodes']>0 and r['depth']>0 and r['pv'][0] in b.legal_moves)
            if r['pv'][0].uci()==solution[0]:
                hit.append(k)
            counts.append(r['nodes'])
            depths.append(r['depth'])
    return dict(binary=ids[tag],bank=digest(bank),positions=len(positions),requested_nodes=10000,
                median_nodes=median(counts),max_nodes=max(counts),median_depth=median(depths),
                correct=len(hit),hits=hit)

if __name__=='__main__':
    print(json.dumps(run(Path(sys.argv[1]),sys.argv[2]),separators=(',',':')))
