"""Inspect round 52 with full game history. The game motivated the term."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
import chess.pgn

from score import ROOT, configure, digest, proof


def study(control, trial, reference):
    binaries = [control, trial, reference]
    hashes = [digest(p) for p in binaries]
    archive = ROOT.parent / 'threats' / 'protected-external.pgn'
    inputs = json.loads((ROOT/'selection.json').read_text())
    audit = json.loads((ROOT.parent/'threats/verified.json').read_text())
    if (hashes[-1] != audit['sha256'] or len(set(hashes)) != 3
            or digest(archive) != inputs['sha256']['threats/protected-external.pgn']):
        raise ValueError("Changed source")
    with archive.open() as stream:
        while game := chess.pgn.read_game(stream):
            if game.headers['Round'] == '52' and game.headers['White'].startswith('gma-engine-'):
                break
    if not game or game.errors:
        raise ValueError("Missing diagnostic game")
    selected = {row['ply']: row['fen'] for row in inputs['diagnostic']}
    selected[40] = None  # The preceding decision, before 21.b5.
    rows = []
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=90))
                   for p in binaries]
        for e in engines[:2]:
            configure(e)
        if configure(engines[2], True) != audit['reference']:
            raise ValueError('Unexpected reference configuration')
        board = game.board()
        for ply, move in enumerate(game.mainline_moves(), 1):
            board.push(move)
            if ply not in selected:
                continue
            if selected[ply] and board.fen() != selected[ply]:
                raise ValueError('Wrong game position')
            answers = [proof(e, board, 320000, reference=i==2) for i, e in enumerate(engines)]
            scores = [r['cp'] if board.turn else -r['cp'] for r in answers]
            rows.append(dict(ply=ply, fen=board.fen(), white_cp=scores, results=answers))
            print(ply, scores, [board.san(board.parse_uci(a['move'])) for a in answers],
                  file=sys.stderr, flush=True)
    if len(rows) != 13:
        raise ValueError('Incomplete diagnostic')
    return dict(pgn=digest(archive), hashes=hashes, nodes=320000, rows=rows)


if __name__ == '__main__':
    print(json.dumps(study(*map(Path,sys.argv[1:])), indent=2))
