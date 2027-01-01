"""Generate a disjoint second block with the same eligibility and proof rules."""
from pathlib import Path
import json,subprocess as sp,sys
from common import HERE,require,digest
from importlib.util import spec_from_file_location,module_from_spec
spec=spec_from_file_location('composition_proof',HERE/'validate.py')
proof_library=module_from_spec(spec)
spec.loader.exec_module(proof_library)
finish=proof_library.finish
import chess
from collections import Counter


def generate(d):
    d.mkdir()
    source=(HERE/'grid.rs').read_text()
    assert source.count('for n in 0..(1usize << 20)')==1
    source=source.replace('for n in 0..(1usize << 20)','for n in (1usize << 20)..(2usize << 20)')
    (d/'grid.rs').write_text(source)
    (d/'grid.sh').write_bytes((HERE/'grid.sh').read_bytes())
    sp.run(['bash',d/'grid.sh',d/'out'],check=True)


def report(path,queen=False):
    pieces=Counter()
    replies=0
    rejected=0
    lines=[]
    for s in path.read_text().splitlines():
        n,ident,fen,key=s.split('|')
        n=int(n)
        code=int(ident)
        lower=0 if queen else 2**20
        require(lower<=n<lower+2**20 and code==(n*7056419+1270559)&0xffffff)
        b=chess.Board(fen)
        file=code>>22
        squares=[(code>>18)&15,(code>>12)&63,(code>>6)&63,33+file,56+file,code&63,48+file]
        require(b.is_valid() and b.fen()==fen and b.turn and not b.is_check())
        require({i:p.symbol() for i,p in b.piece_map().items()}==dict(zip(squares,'KQBPkqp' if queen else 'KQBPkrp',strict=True)))
        require(len(b.piece_map())==7 and finish(b) is None)
        solution=b.parse_uci(key)
        require(not b.gives_check(solution) and not b.is_capture(solution) and not solution.promotion)
        pieces[b.piece_at(solution.from_square).symbol()]+=1
        proof={}
        for first in list(b.legal_moves):
            b.push(first)
            forced=False
            for reply in list(b.legal_moves):
                b.push(reply)
                answer=finish(b)
                b.pop()
                forced=answer is not None
                if not forced:break
                if first==solution:proof[reply.uci()]=answer
            b.pop()
            require(forced==(first==solution))
            rejected+=int(not forced)
        require(proof and b.fen()==fen)
        lines.append(dict(n=n,key=key,answers=proof))
        replies+=len(proof)
    v=dict(sha256=digest(path),library=chess.__version__,exercises=len(lines),alternative_roots=rejected,
           defenses=replies,piece=dict(sorted(pieces.items())),lines=lines)
    initial={s.split('|')[2] for s in (HERE/'keys.txt').read_text().splitlines()}
    new={s.split('|')[2] for s in path.read_text().splitlines()}
    bank={s[1].split()[0] for s in json.loads((HERE.parents[2]/'assets/problems.json').read_text())}
    require(len(new)==v['exercises'] and not initial&new and len(initial)==110)
    require(not ({fen.split()[0] for fen in initial|new}&bank))
    return v

if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(report(HERE/'reserve.txt'),indent=2))
    else:
        folder=Path(sys.argv[1])
        generate(folder)
        v=report(folder/'out/keys.txt')
        with (folder/'reserve.json').open('x') as f:print(json.dumps(v,indent=2),file=f)
        print(v['exercises'],v['alternative_roots'],v['defenses'],v['piece'])
