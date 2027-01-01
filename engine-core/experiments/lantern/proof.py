"""Verify every retained answer and refute every other legal first move."""
from pathlib import Path
import chess,sys,hashlib,json
from collections import Counter

def finish(board):
    for m in board.legal_moves:
        if not board.gives_check(m):
            continue
        board.push(m)
        won=board.is_checkmate()
        board.pop()
        if won:
            return m.uci()
    return None

def validate(path):
    seen=set()
    replies=0
    refuted=0
    dist=Counter()
    lines=[]
    for raw in path.read_text().splitlines():
        n,code,fen,key=raw.split('|')
        q=int(code)
        assert 0<=int(n)<2**20 and q==(int(n)*7056419+1270559)&0xffffff
        f=q>>22
        squares=[(q>>18)&15,(q>>12)&63,(q>>6)&63,33+f,56+f,q&63,48+f]
        b=chess.Board(fen)
        assert b.fen()==fen and b.is_valid() and b.turn and not b.is_check()
        assert {sq:p.symbol() for sq,p in b.piece_map().items()}==dict(zip(squares,"KQRPkqp",strict=True))
        assert len(b.piece_map())==7 and b.board_fen() not in seen
        seen.add(b.board_fen())
        target=b.parse_uci(key)
        assert target.promotion is None and b.is_capture(target)
        assert len(list(b.generate_legal_captures()))>=2
        dist[b.piece_at(target.from_square).symbol()]+=1
        line={}
        for m in list(b.legal_moves):
            b.push(m)
            assert not b.is_checkmate()
            options=list(b.legal_moves)
            for defense in options:
                b.push(defense)
                mate=finish(b)
                b.pop()
                if mate is None:
                    break
                if m==target:line[defense.uci()]=mate
            else:
                if options:assert m==target,(fen,m)
            if m==target:
                assert options and len(line)==len(options)
                replies+=len(options)
            else:
                refuted+=1
            b.pop()
        assert b.fen()==fen and line
        lines.append(dict(n=int(n),key=key,answers=line))
    here=Path(__file__).resolve().parent
    old=here.parent/'invasion'
    for name in ['keys','reserve','queen']:
        other={r.split('|')[2].split()[0] for r in (old/(name+'.txt')).read_text().splitlines()}
        assert not seen&other
    assert not seen&{p[1].split()[0] for p in json.loads((here.parents[2]/'assets/problems.json').read_text())}
    return dict(sha256=hashlib.sha256(path.read_bytes()).hexdigest(),library=chess.__version__,
                exercises=len(seen),alternative_roots=refuted,defenses=replies,
                piece=dict(sorted(dist.items())),lines=lines)

if __name__=='__main__':
    if not __debug__:raise RuntimeError('Enable assertions')
    print(json.dumps(validate(Path(sys.argv[1])),indent=2))
