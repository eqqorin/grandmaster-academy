"""Find early missed defenses in the new games and independently recheck at 1M."""
import json
from pathlib import Path
import sys

import chess.engine

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'opening_decisions'))
from diagnose import locate, digest, STOCKFISH, position, configure, analyze


def review(ref):
    report = json.loads((HERE / 'repeat.json').read_text())
    if report['sha256'][-1] != STOCKFISH or digest(ref) != STOCKFISH:
        raise ValueError('Wrong reference')
    rows = []
    with chess.engine.SimpleEngine.popen_uci(str(ref), timeout=120) as engine:
        configure(engine, True)
        for i, game in enumerate(report['games'], 1):
            moves = game['moves'].split()
            row = locate(ref, (i, [], moves, game['white'] == 0))
            row['version'] = game['version']
            for check in row['checks']:
                ply = check['ply'] - 1
                b = position(moves[:ply])
                move = b.parse_uci(moves[ply])
                if b.fen() != check['fen'] or b.san(move) != check['played']:
                    raise ValueError('Invalid game or history')
                check['nodes'], check['depth'] = game['search'][ply]
                candidate = b.parse_san(check['best'])
                preferred, line = analyze(engine, b, 1000000, candidate)
                played, reply = analyze(engine, b, 1000000, move)
                check['recheck'] = dict(candidate=preferred, played=played, loss=preferred-played,
                                        line=b.variation_san(line[:10]), reply=b.variation_san(reply[:10]))
            print(i, [(r['played'], r['best'], r['loss'], r['recheck']['loss'])
                      for r in row['checks']], file=sys.stderr, flush=True)
            rows.append(row)
    return dict(sha256=report['sha256'], recheck_nodes=1000000, games=rows)


if __name__ == '__main__':
    print(json.dumps(review(Path(sys.argv[1]).resolve()), indent=2))
