"""Check all preselected starts against the complete pre-filtered quiet data."""
from examples import HERE,digest,group,key,require,load,OLD
from teacher import boards,data
import sys,json
from pathlib import Path
import chess.pgn


def audit(work):
    book=HERE.parent/'rookrace/development.pgn'
    require(digest(book)==load(OLD/'screen.json')['book'])
    rows,_=data(work)
    groups={r[1] for r in rows}
    seen=set()
    for r in rows:
        seen.add(key(chess.Board(r[2])))
        for b in boards(r):
            seen.add(key(b))
    require(len(seen)==3*len(rows))
    starts=[]
    with book.open() as f:
        for i in range(256):
            g=chess.pgn.read_game(f)
            require(g and not g.errors)
            if not 24<=i<56:
                continue
            b=g.board()
            for ply,m in enumerate(g.mainline_moves(),1):
                require(b.is_legal(m))
                b.push(m)
                if ply==8:
                    opening=group(b)
            require(b.ply()==16 and not b.is_game_over())
            starts.append(dict(index=i,opening=opening,position=b.fen(),group_seen=opening in groups,
                               placement_seen=key(b) in seen))
        require(chess.pgn.read_game(f) is None)
    require(len({r['opening'] for r in starts})==len({r['position'] for r in starts})==32)
    return dict(book=digest(book),compared=len(seen),groups=len(groups),records=starts,
                overlaps=[r['index'] for r in starts if r['group_seen'] or r['placement_seen']])


if __name__=='__main__':
    print(json.dumps(audit(Path(sys.argv[1])),indent=2))
