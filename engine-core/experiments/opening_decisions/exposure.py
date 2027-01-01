"""Count opportunities to apply the rule in actual games, excluding scripted moves."""
from contextlib import ExitStack
from argparse import ArgumentParser
import json
from pathlib import Path
import chess.engine
from cases import HERE, applies, signature
from diagnose import digest, position


def review(name, engines, hashes):
    path = HERE / (name + '.jsonl')
    header, *pairs, end = map(json.loads, path.read_text().splitlines())
    if header['engine_sha256'][0] != hashes[1] or not end['complete']:
        raise ValueError('Incomplete comparison or wrong engine')
    if name == 'prior' and header['engine_sha256'][1] != hashes[0]:
        raise ValueError('Wrong control')
    count = 0
    rows = []
    for i, pair in enumerate(pairs):
        for j, game in enumerate(pair['games']):
            board = position(pair['opening'].split())
            for token in game['moves'].split():
                if board.turn == (game['white'] == 0):
                    count += 1
                    if applies(board):
                        before, after = [signature(e, board, 20_000) for e in engines]
                        rows.append(dict(game=i*2+j+1, ply=board.ply()+1, fen=board.fen(),
                                         timed=board.san(board.parse_uci(token)),
                                         prior=board.san(before[0]), trial=board.san(after[0])))
                board.push_uci(token)
    return dict(turns=count, eligible=len(rows), games=len({r['game'] for r in rows}),
                changed_at_20000=sum(r['prior'] != r['trial'] for r in rows), positions=rows)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('paths', nargs=2, type=Path)
    args = parser.parse_args()
    hashes = [digest(p) for p in args.paths]
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve())))
                   for p in args.paths]
        data = {name: review(name, engines, hashes) for name in ['prior', 'reference']}
        print(json.dumps(data, indent=2))
