"""Locate large concessions in the previous eight timed games."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'opening_decisions'))
from diagnose import locate, digest, STOCKFISH, position


def games(ref):
    if digest(ref) != STOCKFISH:
        raise ValueError('Wrong reference')
    cases = []
    for tag in ('duel', 'repeat'):
        report = json.loads((HERE.parent / 'king_defense' / (tag + '.json')).read_text())
        if report['sha256'][-1] != STOCKFISH or len(report['games']) != 4:
            raise ValueError('Unexpected match')
        cases.extend((tag, i, g) for i, g in enumerate(report['games'], 1))

    def scan(case):
        tag, i, game = case
        played = game['moves'].split()
        row = locate(ref, (i, [], played, game['white'] == 0))
        for turn in row['checks']:
            ply = turn['ply'] - 1
            turn.update(nodes=game['search'][ply][0], moves=' '.join(played[:ply]))
            if position(played[:ply]).fen() != turn['fen']:
                raise ValueError('Invalid game history')
        row.update(version=game['version'], match=tag)
        return row

    with ThreadPoolExecutor(2) as pool:
        return dict(sha256=STOCKFISH, games=list(pool.map(scan, cases)))


if __name__ == '__main__':
    print(json.dumps(games(Path(sys.argv[1])), indent=2))
