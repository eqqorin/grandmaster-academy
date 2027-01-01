"""Review missed conversions using the played move and a fresh unrestricted search."""
from argparse import ArgumentParser
import json
from pathlib import Path
import chess
import chess.engine

from archive import STOCKFISH, configure, digest

FOLDER = Path(__file__).resolve().parent / 'restricted'


def assess(ref, b, nodes, forced=None):
    info = ref.analyse(b, chess.engine.Limit(nodes=nodes), game=object(),
                       root_moves=[forced] if forced is not None else None)
    score = info['score'].relative
    return dict(move=b.san(info['pv'][0]), cp=score.score(), mate=score.mate(),
                line=b.variation_san(info['pv'][:8]))


def value(row):
    if row['mate'] is not None:
        return 500 if row['mate'] > 0 else -500
    return max(-500, min(500, row['cp']))


def review(ref, start, moves, color):
    b = chess.Board(start)
    candidates = []
    for ply, uci in enumerate(moves.split(), 1):
        move = b.parse_uci(uci)
        if b.turn == color and b.legal_moves.count() > 1:
            best = assess(ref, b, 30000)
            if best['move'] != b.san(move) and value(best) > -100:
                played = assess(ref, b, 30000, move)
                candidates.append((value(best) - value(played), b.copy(), move, ply))
        b.push(move)
    # Look for a decision while the game is still competitive. Distinguish
    # the 30k screening result from the deeper estimate, including reversals.
    verified = []
    for _, position, move, ply in sorted(candidates, key=lambda x: -x[0])[:3]:
        best = assess(ref, position, 500000)
        played = assess(ref, position, 500000, move)
        if best['move'] != played['move'] and value(best) > value(played):
            verified.append(dict(ply=ply, fen=position.fen(), played=played, unrestricted=best))
    return max(verified, key=lambda r: value(r['unrestricted']) - value(r['played']), default=None)


def inspect(binary):
    if digest(binary) != STOCKFISH:
        raise ValueError('Unexpected reference')
    starts = json.loads((FOLDER / 'starts.json').read_text())['starts']
    header, *pairs, summary = [json.loads(s) for s in (FOLDER / 'endgames.jsonl').read_text().splitlines()]
    if header['engine_sha256'][1] != STOCKFISH or not summary['complete']:
        raise ValueError('Incomplete match')
    rows = []
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve())) as ref:
        configure(ref, True)
        for start, pair in zip(starts, pairs, strict=True):
            if start['fen'] != pair['start']['fen']:
                raise ValueError('Unexpected diagram')
            score = start['mate_white'] if start['mate_white'] is not None else start['cp_white']
            if not score:
                continue
            white = score > 0
            game, = [g for g in pair['games'] if (g['white'] == 0) == white]
            if game['score'] != 1:
                rows.append(dict(diagram=start['diagram'], engine_white=white, score=game['score'],
                                 review=review(ref, start['fen'], game['moves'], white)))
    return rows


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stockfish', type=Path)
    args = parser.parse_args()
    print(json.dumps(inspect(args.stockfish), indent=2))
