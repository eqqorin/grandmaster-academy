"""Look for a later turning point in the game with the best screening estimate."""
import argparse
import json
from pathlib import Path
import sys

import chess
import chess.engine
import chess.pgn

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from defensive_decisions import analyze
from gauntlet import configure, digest


def trace(binary, doc, archives):
    rows = [(r['review_cp'], study, game, r) for study in doc['matches']
            for game in study['games'] for r in game['reviews']]
    _, study, record, position = max(rows, key=lambda row: row[0])
    path, = [d / study['source'] for d in archives if (d / study['source']).is_file()]
    if digest(path) != study['pgn_sha256'] or digest(binary) != doc['teacher']:
        raise ValueError("Different archive or reference")
    with path.open() as stream:
        while game := chess.pgn.read_game(stream):
            if (game.headers['Round'] == record['round']
                    and game.headers[record['color'].title()].startswith('gma-engine-')):
                break
        if not game or game.errors:
            raise ValueError("Missing game")
    b = game.board()
    decisions = []
    nodes = 1000000
    start = position['ply']
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve()), timeout=120) as engine:
        if configure(engine, True) != doc['reference']:
            raise ValueError("Different reference settings")
        for ply, m in enumerate(game.mainline_moves(), 1):
            if ply == start and b.fen() != position['fen']:
                raise ValueError("Wrong game")
            if start <= ply < start+12:
                score, line = analyze(engine, b.copy(stack=False), nodes)
                cp, response = analyze(engine, b.copy(stack=False), nodes, m)
                decisions.append(dict(ply=ply, fen=b.fen(), best=b.san(line[0]), played=b.san(m),
                                      best_cp=score, played_cp=cp, alternative=b.variation_san(line[:8]),
                                      continuation=b.variation_san(response[:8])))
                print(ply, b.san(m), cp, b.san(line[0]), score, file=sys.stderr, flush=True)
            b.push(m)
    return dict(teacher=doc['teacher'], source=study['source'], round=record['round'], color=record['color'],
                nodes=nodes, perspective='side to move', decisions=decisions)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--teacher', type=Path, required=True)
    p.add_argument('review', type=Path)
    p.add_argument('archives', type=Path, nargs='+')
    a = p.parse_args()
    print(json.dumps(trace(a.teacher, json.loads(a.review.read_text()), a.archives), indent=2))
