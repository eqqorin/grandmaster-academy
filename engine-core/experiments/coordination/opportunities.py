"""Check how often the mate search could help on recorded moves, ignoring search limits."""
from collections import Counter
import json
from pathlib import Path

import chess
import chess.pgn
from check_quiet import digest, forces


def classify(pgn, sha, moves):
    totals = Counter(games=0, turns=0, eligible=0, mate_in_one=0, mate_in_two=0)
    if digest(pgn) != sha:
        raise ValueError("Wrong game archive")
    plies = 0
    with pgn.open() as stream:
        while game := chess.pgn.read_game(stream):
            if game.errors or game.headers['Result'] == '*':
                raise ValueError("Invalid game")
            totals['games'] += 1
            b = game.board()
            side = 'Stockfish' not in game.headers['White']
            for m in game.mainline_moves():
                if b.turn == side and b.ply() >= int(game.headers['OpeningPlies']):
                    totals['turns'] += 1
                    heavy = b.occupied_co[b.turn] & (b.rooks | b.queens)
                    edge = chess.BB_RANK_1 | chess.BB_RANK_8 | chess.BB_FILE_A | chess.BB_FILE_H
                    if b.occupied.bit_count() <= 8 and heavy and b.kings & b.occupied_co[not b.turn] & edge:
                        totals['eligible'] += 1
                        results = [forces(b, key) for key in b.legal_moves]
                        if -1 in results:
                            totals['mate_in_one'] += 1
                        elif any(results):
                            totals['mate_in_two'] += 1
                b.push(m)
                plies += 1
    if plies != moves:
        raise ValueError("Inconsistent ply count")
    return totals


if __name__ == '__main__':
    root = Path(__file__).resolve().parent
    games = json.loads((root/'matches.json').read_text())
    evidence = {name: classify(root/(name+'.pgn'), r['pgn_sha256'], r['plies'])
                for name, r in games.items() if r['reference']}
    print(json.dumps(evidence, indent=2))
