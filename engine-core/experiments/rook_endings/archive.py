"""One rook ending per historical game, excluding the tactics FENs."""
from argparse import ArgumentParser
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess
import chess.engine
import chess.pgn

CORE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(CORE / 'experiments/bitboards'))
from match import STOCKFISH, digest
from gauntlet import configure


def positions():
    seen = {' '.join(item[1].split()[:4])
            for item in json.loads((CORE.parent / 'assets/problems.json').read_text())}
    for path in sorted((CORE / 'experiments').glob('*/*external.pgn')):
        with path.open() as stream:
            number = 0
            while game := chess.pgn.read_game(stream):
                number += 1
                if game.errors:
                    raise ValueError('Bad PGN', path)
                names = [game.headers[c] for c in ['White', 'Black']]
                if not any(name.startswith('Stockfish 19') for name in names):
                    continue
                b = game.board()
                for ply, move in enumerate(game.mainline_moves(), 1):
                    b.push(move)
                    if (b.knights | b.bishops | b.queens or not b.pawns
                            or not b.rooks & b.occupied_co[0] or not b.rooks & b.occupied_co[1]
                            or b.is_check() or b.legal_moves.count() < 3):
                        continue
                    key = ' '.join(b.fen().split()[:4])
                    if key not in seen:
                        seen.add(key)
                        yield dict(source=str(path.relative_to(CORE)), game=number, ply=ply, fen=b.fen())
                    break


def check(binary, before, after):
    if digest(binary) != STOCKFISH:
        raise ValueError('Unexpected reference')
    rows = list(positions())
    with ExitStack() as stack:
        ref, old, new = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve())))
                         for p in (binary, before, after)]
        configure(ref, True)
        for row in rows:
            b = chess.Board(row['fen'])
            choices = []
            for engine in (old, new):
                answer = engine.play(b, chess.engine.Limit(nodes=20000), game=object())
                if answer.move not in b.legal_moves:
                    raise ValueError('Illegal reply')
                choices.append(answer.move.uci())
            best = ref.analyse(b, chess.engine.Limit(nodes=150000), game=object())
            row.update(choices=choices, best=best['pv'][0].uci())
            if choices[0] != choices[1]:
                # Independent forced-move searches, one cold table per move.
                row['cp'] = []
                for move in choices:
                    result = ref.analyse(b, chess.engine.Limit(nodes=150000), game=object(),
                                         root_moves=[b.parse_uci(move)])
                    row['cp'].append(result['score'].relative.score(mate_score=30000))
    return dict(positions=len(rows), agreements=[sum(r['choices'][i] == r['best'] for r in rows)
                                                for i in (0, 1)], rows=rows)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('paths', nargs='*', type=Path, metavar='ENGINE')
    args = parser.parse_args()
    if len(args.paths) not in (0, 3):
        parser.error('Provide Stockfish, baseline and candidate, or omit all three to list FENs')
    print(json.dumps(check(*args.paths) if args.paths else list(positions()), indent=2))
