"""Find an early costly Crownforge decision in each of the previous 12 losses."""
from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys

import chess
import chess.engine

HERE = Path(__file__).resolve().parent
CORE = HERE.parents[1]
sys.path.insert(0, str(CORE / 'experiments/bitboards'))
from match import STOCKFISH, digest
from gauntlet import configure
from defensive_decisions import analyze

SOURCE = HERE.parent / 'conversion/guarded/reference.jsonl'


def games():
    header, *rows, footer = map(json.loads, SOURCE.read_text().splitlines())
    if not footer['complete'] or header['engine_sha256'][1] != STOCKFISH or footer['losses'] != 12:
        raise ValueError('Expected the previous 12 reference losses')
    for i, row in enumerate(rows):
        for j, game in enumerate(row['games']):
            yield 2 * i + j + 1, row['opening'].split(), game['moves'].split(), game['white'] == 0


def position(moves):
    board = chess.Board()
    for token in moves:
        board.push_uci(token)
    return board


def locate(binary, args):
    index, opening, played, white = args
    board = position(opening)
    checks = []
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve()), timeout=90) as ref:
        configure(ref, True)
        for token in played[:60]:
            move = board.parse_uci(token)
            if board.turn == white and board.legal_moves.count() > 1:
                value, pv = analyze(ref, board, 20_000)
                if value < -350:
                    break
                if move != pv[0]:
                    actual, _ = analyze(ref, board, 20_000, move)
                    if value - actual >= 38 and actual < -50:
                        best, line = analyze(ref, board, 300_000)
                        forced, response = analyze(ref, board, 300_000, move)
                        if line[0] != move and best - forced >= 20:
                            checks.append(dict(fen=board.fen(), ply=board.ply()+1,
                                               played=board.san(move), best=board.san(line[0]),
                                               before=best, after=forced, loss=best-forced,
                                               line=board.variation_san(line[:8]),
                                               reply=board.variation_san(response[:8])))
                            if best - forced >= 75 and forced <= -85:
                                break
            board.push(move)
    return dict(game=index, white=white, checks=checks)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('binary', type=Path)
    parser.add_argument('--jobs', type=int, default=1, choices=range(1, 9))
    args = parser.parse_args()
    if digest(args.binary) != STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    with ThreadPoolExecutor(args.jobs) as pool:
        for row in pool.map(lambda game: locate(args.binary, game), games()):
            print(json.dumps(row), flush=True)
