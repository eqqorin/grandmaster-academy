"""Apply the existing opening screen to the four new move-one games."""
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'opening_decisions'))
from diagnose import STOCKFISH, digest, locate

if __name__ == '__main__':
    reference = Path(sys.argv[1])
    matches = json.loads((HERE / 'normal.json').read_text())
    if digest(reference) != STOCKFISH or matches['sha256'][-1] != STOCKFISH:
        raise ValueError('Wrong reference')
    records = []
    for i, game in enumerate(matches['games'], 1):
        positions = locate(reference, (i, [], game['moves'].split(), game['white'] == 0))
        records.append(dict(version=game['version'], **positions))
    print(json.dumps(dict(sha256=matches['sha256'], games=records), indent=2))
