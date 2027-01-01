"""Locate swings with actual move histories and recheck selected decisions."""
from argparse import ArgumentParser
import json
from pathlib import Path
import sys

import chess
import chess.engine

HERE = Path(__file__).resolve().parent
ORIGIN = HERE.parent / 'rook_endings'
sys.path.insert(0, str(ORIGIN))
from archive import configure, STOCKFISH, digest


def score(ref, board, nodes, side, force=None):
    if board.is_repetition(3) or board.is_fifty_moves():
        return dict(cp=0, pv='claimed draw')
    end = board.outcome()
    if end:
        return dict(cp=0 if end.winner is None else (10000 if end.winner == side else -10000),
                    pv=end.result())
    reply = ref.analyse(board, chess.engine.Limit(nodes=nodes), game=object(),
                        root_moves=None if force is None else [force])
    return dict(cp=reply['score'].pov(side).score(mate_score=10000),
                pv=board.variation_san(reply['pv'][:8]))


def check(ref, ply, board, move):
    best = score(ref, board, 1_000_000, board.turn)
    forced = score(ref, board, 1_000_000, board.turn, move)
    return dict(ply=ply, fen=board.fen(), played=board.san(move), best=best, forced=forced)


def inspect(ref, pair, game):
    board = chess.Board(pair['start']['fen'])
    side = game['white'] == 0
    trials = []
    for ply, token in enumerate(game['moves'].split(), 1):
        move = board.parse_uci(token)
        if board.turn == side and board.legal_moves.count() > 1:
            best = score(ref, board, 120_000, side)
            child = board.copy()
            child.push(move)
            played = score(ref, child, 120_000, side)
            drop = min(500, best['cp']) - max(-500, played['cp'])
            if best['cp'] >= -70:
                trials.append((drop, ply, board.copy(), move))
        board.push(move)
    review = [check(ref, ply, pos, move)
              for _, ply, pos, move in sorted(trials, key=lambda x: -x[0])[:4]]
    return dict(index=pair['index'] + 1, white=side, nodes=1_000_000, turns=review)


def follow(ref, pair, game):
    """Audit the first three White choices from the new diagram 12 replay."""
    report = json.loads((HERE / 'decisions.json').read_text())
    replay, = [g for g in report['games'] if g['index'] == 12 and g['version'] == 'candidate']
    board = chess.Board(pair['start']['fen'])
    for token in game['moves'].split()[:replay['replayed_plies']]:
        board.push_uci(token)
    if board.fen() != replay['fen']:
        raise ValueError('Wrong start for decision replay')
    turns = []
    for token in replay['moves'].split():
        move = board.parse_uci(token)
        if board.turn == chess.WHITE:
            turns.append(check(ref, len(board.move_stack) + 1, board, move))
            if len(turns) == 3:
                break
        board.push(move)
    return dict(index=12, white=True, nodes=1_000_000, turns=turns)


def run(binary, replay):
    if digest(binary) != STOCKFISH:
        raise ValueError('Wrong Stockfish binary')
    path = ORIGIN / 'restricted/endgames.jsonl'
    header, *pairs, end = map(json.loads, path.read_text().splitlines())
    if not end['complete'] or header['engine_sha256'][1] != STOCKFISH:
        raise ValueError('Unverified game source')
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve())) as ref:
        configure(ref, True)
        for i, white in [(4, False), (10, True), (12, True)]:
            pair = pairs[i - 1]
            game, = [g for g in pair['games'] if (g['white'] == 0) == white]
            if not replay:
                yield inspect(ref, pair, game)
            elif i == 12:
                yield follow(ref, pair, game)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('binary', type=Path)
    parser.add_argument('--follow', action='store_true', help='Check the new game in decisions.json')
    args = parser.parse_args()
    for row in run(args.binary, args.follow):
        print(json.dumps(row), flush=True)
