"""Compare each changed benchmark answer at a higher, fixed per-move budget."""
import sys
import json
from pathlib import Path
import chess.engine

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'shelter'))
from review import digest, configure, search


def read(p):
    return json.loads(p.read_text())


def verify(folder,ref):
    data=read(folder/'comparison.json')
    selected=data['selected']
    controls=[read(folder/f'bench-{key}.json')['benchmark'] for key in ['default',selected]]
    expected=read(HERE.parent/'shelter/matches.json')['shelter-external']
    if digest(ref)!=expected['hashes'][1]:
        raise ValueError("Reference")
    book=Path('assets/problems.json')
    if digest(book)!=read(folder/'bench-default.json')['puzzles']:
        raise ValueError("Benchmarks")
    pool={row[0]:row for row in read(book)}
    changes={}
    for n in ('10000','20000'):
        a,b=[group[n]['missed'] for group in controls]
        for key in sorted(a.keys()^b.keys()):
            _,fen,line,_,theme=pool[key]
            board=chess.Board(fen)
            answer=board.san(board.parse_uci(line[0]))
            item=(key,fen,theme,answer,a.get(key,answer),b.get(key,answer))
            changes.setdefault(item,[]).append(int(n))
    records=[]
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=90) as sf:
        if configure(sf,True)!=expected['reference']:
            raise ValueError('Options')
        for (key,fen,theme,answer,a,b),budgets in sorted(changes.items()):
            board=chess.Board(fen)
            left,right=[search(sf,board,240000,m) for m in [a,b]]
            records.append(dict(id=key,fen=fen,theme=theme,budgets=budgets,answer=answer,
                                control=left,trial=right,gap=right['score']-left['score']))
    return dict(selected=selected,reference=digest(ref),records=records)


if __name__=='__main__':
    print(json.dumps(verify(*map(Path,sys.argv[1:])),indent=2))
