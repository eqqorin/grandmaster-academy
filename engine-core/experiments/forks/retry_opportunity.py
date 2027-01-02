"""Play the most promising screened decision with archived Crownforge builds."""
import argparse
import json
from pathlib import Path
import sys

import chess
import chess.engine

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from gauntlet import configure, digest


def probe(binary, fen, hashes):
    sha = digest(binary)
    if sha not in hashes:
        raise ValueError("Expected an archived Crownforge build")
    b = chess.Board(fen)
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve()), timeout=180) as engine:
        configure(engine)
        data = []
        for limit in (60000, 240000, 960000, 3840000):
            r = engine.analyse(b, chess.engine.Limit(nodes=limit), game=object())
            if not r['pv'] or not 0 < r['nodes'] <= limit:
                raise ValueError("Missing result or wrong search budget")
            data.append(dict(nodes=r['nodes'], depth=r['depth'], score=r['score'].relative.score(mate_score=5000),
                             pv=b.variation_san(r['pv'][:8])))
    return dict(name=hashes[sha], sha=sha, results=data)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('review', type=Path)
    p.add_argument('verified', type=Path)
    p.add_argument('binaries', nargs='+', type=Path)
    a = p.parse_args()
    doc = json.loads(a.review.read_text())
    hashes = {m['candidate']: m['pgn'].split('-')[0] for m in json.loads(a.verified.read_text())['matches']}
    rows = [r for study in doc['matches'] for game in study['games'] for r in game['reviews']]
    fen = max(rows, key=lambda r: r['review_cp'])['fen']
    reports = [probe(binary, fen, hashes) for binary in a.binaries]
    print(json.dumps(dict(fen=fen, probes=reports), indent=2))
