"""Recheck the final native guarded build and every puzzle with legal en passant."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine

from positions import HERE, CORE, previous, history
from games import digest
from audit import signature
from check import capture


def verify(before, final):
    report = json.loads((HERE / 'checks.json').read_text())
    roots = previous() + json.loads((HERE / 'positions.json').read_text())
    puzzles = json.loads((CORE.parent / 'assets/problems.json').read_text())
    ep = sorted({fen for _,fen,_,_,theme in puzzles
                 if theme != 'mateIn1' and chess.Board(fen).has_legal_en_passant()})
    with ExitStack() as stack:
        old, new = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=120))
                    for p in (before,final)]
        for i, row in enumerate(roots):
            if capture(new, history(row,'moves')) != report['rows'][i]['guarded']:
                raise ValueError(f'Inconsistent search at index {i}')
        for fen in ep:
            board = chess.Board(fen)
            for nodes in (10000,20000):
                if signature(old,board,nodes) != signature(new,board,nodes):
                    raise ValueError(f'Changed puzzle with en passant at {nodes} nodes')
    return dict(sha256=list(map(digest,(before,final))), histories=len(roots), ep_puzzles=ep)


if __name__ == '__main__':
    print(json.dumps(verify(*map(Path,sys.argv[1:])),indent=2))
