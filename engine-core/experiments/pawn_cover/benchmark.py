"""Play the 24 BK positions from chessprogramming.net/python-chess/ on a fixed budget."""
from contextlib import ExitStack
import hashlib
import sys
from pathlib import Path
import chess.engine
from reference import digest, STOCKFISH, configure
from research import write


def benchmark(epd, paths):
    rows=[]
    for i,line in enumerate(epd.read_text().strip().splitlines(),1):
        b=chess.Board()
        info=b.set_epd(line)
        if not b.is_valid() or info['id']!=f'BK.{i:02d}' or len(info['bm'])!=1:
            raise ValueError('Unexpected reference position',i)
        rows.append((info['id'],b,info['bm'][0]))
    if len(rows)!=24 or digest(paths[2])!=STOCKFISH:
        raise ValueError('Invalid benchmark')
    with ExitStack() as stack:
        engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p),timeout=150))
                 for p in paths]
        for e in engines[:2]:
            configure(e)
        settings=configure(engines[2],True)
        records=[]
        for name,b,expected in rows:
            values=[]
            for e in engines:
                r=e.analyse(b,chess.engine.Limit(nodes=89792),game=object())
                m=r['pv'][0]
                b.variation_san(r['pv'])
                values.append(dict(move=m.uci(),depth=r['depth'],nodes=r['nodes'],hit=m==expected))
            print(name,b.san(expected),[b.san(b.parse_uci(v['move'])) for v in values],flush=True)
            records.append(dict(id=name,searches=values))
    totals=[sum(row['searches'][i]['hit'] for row in records) for i in range(3)]
    print(totals)
    return dict(sha256=list(map(digest,paths)),settings=settings,nodes=89792,
                source='https://www.chessprogramming.net/python-chess/',
                positions=hashlib.sha256('\n'.join(b.fen()+' '+m.uci() for _,b,m in rows).encode()).hexdigest(),
                totals=totals,records=records)


if __name__=='__main__':
    write('benchmark',benchmark(Path(sys.argv[1]),[Path(p).resolve() for p in sys.argv[2:]]))
