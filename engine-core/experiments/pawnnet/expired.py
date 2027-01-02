"""Diagnose every missed search using the prior forecast test on this log."""
import json
from pathlib import Path
import sys
import chess.pgn

from corpus import ROOT, HERE, digest, require, load

sys.path.insert(0, str(ROOT / 'levers/storm'))
import replies


def positions():
    tag = 'pawnnet-external'
    m = load(HERE / 'matches.json')[tag]
    log = HERE / (tag + '.jsonl')
    pgn = HERE / (tag + '.pgn')
    require(digest(log) == m['log_sha256'] and digest(pgn) == m['pgn_sha256'])
    total = []
    with pgn.open() as f:
        for pair in list(map(json.loads, log.read_text().splitlines()))[1:-1]:
            for g in pair['games']:
                game = chess.pgn.read_game(f)
                require(not game.errors and int(game.headers['Round']) == pair['index'] + 1)
                b = game.board()
                moves = list(game.mainline_moves())
                require([x.uci() for x in moves[16:]] == g['moves'].split())
                for ply, mv in enumerate(moves, 1):
                    j = ply - 17
                    if j >= 0 and j % 2 == g['white'] and not all(g['search'][j]):
                        n, depth = g['search'][j]
                        event = dict(round=pair['index'] + 1, ply=ply, nodes=n, depth=depth,
                                     elapsed_ms=g['elapsed_ms'][0][j // 2])
                        total.append(event)
                        prior = g['search'][j - 2] if j >= 2 else None
                        yield b.copy(), dict(**event, played=b.san(mv), fen=b.fen(), prior=prior)
                    b.push(mv)
        require(chess.pgn.read_game(f) is None)
    require(total == m['candidate_depth_zero'])


if __name__ == '__main__':
    replies.HERE, replies.positions = HERE, positions
    if sys.argv[1] == '--audit':
        result = replies.audit(load(HERE / 'expired.json'))
    else:
        result = replies.run(*map(Path, sys.argv[1:]))
        replies.audit(result)
    print(json.dumps(result, indent=2))
