"""Revisit the six most favorable unique positions with a different suggested move."""
import argparse
import json
from pathlib import Path
import sys

import chess
import chess.engine

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from defensive_decisions import analyze
from gauntlet import configure, digest


def recheck(binary, doc):
    if doc['teacher'] != digest(binary):
        raise ValueError("Incorrect reference")
    unique = {}
    for match in doc['matches']:
        for game in match['games']:
            for r in game['reviews']:
                if r['played'] == r['best']:
                    continue
                key = tuple(r['fen'].split()[:4])
                row = dict(pgn=match['source'], round=game['round'], color=game['color'], **r)
                if key not in unique or r['review_cp'] > unique[key]['review_cp']:
                    unique[key] = row
    selected = sorted(unique.values(), key=lambda r: -r['review_cp'])[:6]
    nodes = 1000000
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve()), timeout=90) as engine:
        if configure(engine, True) != doc['reference']:
            raise ValueError("Different reference settings")
        for r in selected:
            board = chess.Board(r['fen'])
            if chess.COLOR_NAMES[board.turn] != r['color'] or board.ply() + 1 != r['ply']:
                raise ValueError("Unexpected board")
            score, line = analyze(engine, board, nodes)
            r['deeper_cp'] = score
            r['deeper_best'] = board.san(line[0])
            r['forced'] = {}
            for move in dict.fromkeys([r['deeper_best'], r['best'], r['played']]):
                cp, pv = analyze(engine, board, nodes, board.parse_san(move))
                r['forced'][move] = dict(cp=cp, line=board.variation_san(pv[:8]))
    return dict(teacher=doc['teacher'], nodes=nodes, eligible=len(unique), records=selected)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--teacher', type=Path, required=True)
    p.add_argument('review', type=Path)
    a = p.parse_args()
    print(json.dumps(recheck(a.teacher, json.loads(a.review.read_text())), indent=2))
