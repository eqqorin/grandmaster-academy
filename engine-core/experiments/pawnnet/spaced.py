"""Black to move, unattacked piece, one to three clear files between pawn files."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import os
import subprocess as sp
import sys
import chess

HERE = Path(__file__).resolve().parent
OLD = HERE.parent/'escapes'
sys.path.insert(0, str(OLD))
import compose
import keys
from keys import require, digest, load


def build(dest, f, tables):
    require(digest(OLD/'compose.py') == 'c4de8daad154c8577bc7e3c99b6f445408df88e96d39ad72da52cb37f1d9fb04')
    work = dest/'src'
    work.mkdir(parents=True)
    compose.sources(work)
    p = work/'generate.c'
    p.write_text(compose.changed(p.read_text(), [
        ('file(a)>=file(b)', 'file(a)+2>file(b) || file(a)+4<file(b) || abs(rank(a)-rank(b))>1'),
        ('''!pawn_attacks(a,unit) && !pawn_attacks(b,unit)
                    && (abs(file(wk)-file(unit))>1 || abs(rank(wk)-rank(unit))>1)''',
         '''pawn_attacks(a,unit) || pawn_attacks(b,unit)
                    || (abs(file(wk)-file(unit))<=1 && abs(rank(wk)-rank(unit))<=1)''')
    ]))
    p = work/'reprobe.rs'
    p.write_text(compose.changed(p.read_text(), [
        ('assert_ne!(attacking[P] | attacking[K], 0);',
         '''assert_eq!(attacking[P] | attacking[K], 0);
        assert!((2..=4).contains(&(right % 8 - left % 8)));
        assert!((left / 8).abs_diff(right / 8) <= 1);''')
    ]))
    sp.run(['bash',work/'checker.sh',dest,f,tables],check=True,
           env=dict(os.environ,MANIFEST=str(compose.MANIFEST)))
    sp.run(['gcc','-std=c11','-Wall','-Wextra','-Werror','-O3','-I'+str(f/'src'),
            '-pthread',work/'generate.c',dest/'check/table.o','-o',dest/'generate'],check=True)


def diagram(row):
    k,a,b,w,bk,x,start,end,v,n=row
    require(1<=k<=3 and 8<=a<40 and 8<=b<40 and 2<=b%8-a%8<=4 and min(a,b)<32)
    require(abs(a//8-b//8)<=1)
    board=chess.Board(None)
    for sq,p in zip((a,b,w,bk,x),'PPKk'+' nbr'[k],strict=True):
        board.set_piece_at(sq,chess.Piece.from_symbol(p))
    board.turn=chess.BLACK
    move=chess.Move(start,end)
    require(len(board.piece_map())==5 and board.is_valid() and not board.is_check())
    require(not board.is_attacked_by(chess.WHITE,x) and board.is_legal(move))
    require(board.legal_moves.count()==n and n>=3 and v in (2,4))
    return board,move,v-2


def report(dest, tables):
    require(digest(OLD/'keys.py') == '721b624fd193ed03098d4652157e72f7d5d9aeefe854dcca7239a23863302dc0')
    meta,sample=keys.analyze(dest)
    # Reuse the archived sampling algorithm and separate Python Syzygy reader.
    keys.diagram=diagram
    meta.update(keys.verify(sample,tables))
    meta['prior']=load(HERE.parent/'levers/keys.json')['cumulative']
    require(meta['prior']==21335448)
    meta['cumulative']=meta['prior']+meta['exercises']
    meta['keys']=[r.hex() for r in sample]
    meta['sources']={name:digest(dest/'src'/name) for name in ('reprobe.rs','generate.c')}
    print(json.dumps(meta,indent=2))


if __name__=='__main__':
    dest,fathom,tables=[Path(p).resolve() for p in sys.argv[1:4]]
    if sys.argv[4:]==['--build']:
        build(dest,fathom,tables)
    elif sys.argv[4:]==['--generate']:
        with ThreadPoolExecutor(max_workers=3) as workers:
            list(workers.map(lambda k: compose.run(dest,tables,k), range(1,4)))
    elif sys.argv[4:]==['--audit']:
        report(dest,tables)
    else:
        raise ValueError("Expected --build, --generate or --audit")
