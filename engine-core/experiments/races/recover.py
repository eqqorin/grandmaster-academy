"""Revisit shared 4,000-node failures without counting new exercises."""
from collections import Counter
from contextlib import ExitStack
import json
from pathlib import Path
import sys
import chess.engine
import chess.syzygy
from positions import ROOT, configure, digest, proof


def run(directory):
    data = json.loads((ROOT/'wide.json').read_text())
    builds = [directory/f'{tag}-uci' for tag in ('clean','trial')]
    hashes = list(map(digest,builds))
    tables = directory/'syzygy'
    for line in (ROOT.parent/'passers/syzygy.sha256').read_text().splitlines():
        checksum,name = line.split()
        if digest(tables/name)!=checksum:
            raise ValueError(name)
    results, seen, counts = [], set(), {}
    with ExitStack() as stack:
        tb = stack.enter_context(chess.syzygy.open_tablebase(str(tables)))
        players = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p),timeout=90)) for p in builds]
        for p in players:
            configure(p)
        for gap,record in data['results'].items():
            if record['engines']!=hashes:
                raise ValueError('Build mismatch')
            for idx,row,first,one,two in record['errors']:
                kind,layout,col,wk,bk,unit,src,dst,wdl,n = bytes.fromhex(row)
                goal = 'W' if wdl==4 else 'D'
                if goal in first:
                    continue
                b = chess.Board(None)
                pts = (wk,bk,unit,32+col+8*(layout&1),32+col+int(gap)+8*(layout>>1))
                for sq,c in zip(pts,'Kk'+' nbr'[kind]+'PP',strict=True):
                    b.set_piece_at(sq,chess.Piece.from_symbol(c))
                if b.board_fen() in seen or not b.is_valid() or b.is_check() or b.legal_moves.count()!=n:
                    raise ValueError(row)
                seen.add(b.board_fen())
                labels = {}
                for m in list(b.legal_moves):
                    b.push(m)
                    labels[m.uci()] = {-2:'W',0:'D',2:'L'}[tb.probe_wdl(b)]
                    b.pop()
                key = chess.Move(src,dst)
                if (tb.probe_wdl(b)+2!=wdl or [m for m,v in labels.items() if v==goal]!=[key.uci()]
                        or first!=labels[one]+labels[two]):
                    raise ValueError(row)
                answers = [proof(p,b,32000) for p in players]
                outcome = ''.join(labels[a['move']] for a in answers)
                group = goal + ('P' if b.piece_type_at(src)==chess.PAWN else 'K')
                counts.setdefault(group,Counter())[outcome]+=1
                results.append([int(gap),idx,b.fen(),key.uci(),group,outcome,*answers])
    if len(results)!=data['summary']['outcomes']['NN']:
        raise ValueError('Missing matches')
    return dict(engines=hashes,source=digest(ROOT/'wide.json'),nodes=32000,counts=counts,rows=results)


if __name__=='__main__':
    print(json.dumps(run(Path(sys.argv[1]).resolve()),indent=2))
