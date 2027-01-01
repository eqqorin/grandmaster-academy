"""Assess where the new replay slipped and recheck all historical move changes."""
from argparse import ArgumentParser
import json
from pathlib import Path

import chess
import chess.engine
from diagnose import HERE, STOCKFISH, analyze, configure, digest, games, position


def inspect(sf, b, moves, nodes):
    row = dict(fen=b.fen(), ply=b.ply() + 1, nodes=nodes)
    for label, move in moves.items():
        value, pv = analyze(sf, b, nodes, move)
        row[label] = dict(move=b.san(pv[0]), cp=value, line=b.variation_san(pv[:8]))
    return row


def trace(sf):
    _, opening, moves, _ = next(g for g in games() if g[0] == 9)
    game = json.loads((HERE / 'retry.json').read_text())
    b = position((opening + moves)[:game['scripted']])
    if b.fen() != game['start']:
        raise ValueError('History mismatch')
    candidates = []
    for token in game['games'][1]['moves'].split():
        move = b.parse_uci(token)
        if b.turn == chess.WHITE and b.legal_moves.count() > 1:
            score, line = analyze(sf, b, 80_000)
            if score < -475:
                break
            if score >= -250 and move != line[0]:
                after, _ = analyze(sf, b, 80_000, move)
                candidates.append((score - after, b.copy(), move))
        b.push(move)
    top = sorted(candidates, key=lambda r: -r[0])[:3]
    return [inspect(sf, board, dict(best=None, played=move), 1_000_000)
            for _, board, move in top]


def historical(sf):
    sample = json.loads((HERE / 'archives.json').read_text())
    for row in sample['positions']:
        if row['prior'] != row['trial']:
            b = chess.Board(row['fen'])
            yield inspect(sf, b, {key: b.parse_san(row[key]) for key in ('prior', 'trial')},
                          1_000_000)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('binary', type=Path)
    args = parser.parse_args()
    if digest(args.binary) != STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    with chess.engine.SimpleEngine.popen_uci(str(args.binary.resolve())) as engine:
        settings = configure(engine, True)
        print(json.dumps(dict(reference=settings, replay=trace(engine),
                              archives=list(historical(engine))), indent=2))
