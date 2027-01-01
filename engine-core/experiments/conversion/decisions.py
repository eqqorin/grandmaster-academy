"""Retry three known missed conversions with the moves leading up to the decision."""
from argparse import ArgumentParser
from contextlib import ExitStack
import io
import json
from pathlib import Path
import sys

import chess
import chess.engine
import chess.pgn

HERE = Path(__file__).resolve().parent
ORIGIN = HERE.parent / 'rook_endings'
sys.path.insert(0, str(ORIGIN))
from archive import STOCKFISH, configure, digest
from gauntlet import play

CASES = [(4, 6), (10, 21), (12, 33)]
NODES = 20_000


def load_cases():
    source = ORIGIN / 'restricted/endgames.jsonl'
    header, *pairs, end = map(json.loads, source.read_text().splitlines())
    if not end['complete'] or header['engine_sha256'][1] != STOCKFISH:
        raise ValueError('Invalid trace')
    swings = {row['index']: row for row in map(json.loads, (HERE / 'swings.jsonl').read_text().splitlines())}
    for index, ply in CASES:
        pair = pairs[index - 1]
        review = swings[index]
        turn, = [t for t in review['turns'] if t['ply'] == ply]
        game, = [g for g in pair['games'] if (g['white'] == 0) == review['white']]
        board = chess.Board(pair['start']['fen'])
        history = game['moves'].split()
        for token in history[:ply - 1]:
            board.push_uci(token)
        if (board.turn != review['white'] or board.fen() != turn['fen']
                or board.san(board.parse_uci(history[ply - 1])) != turn['played']):
            raise ValueError('History differs from decision under review')
        yield index, board, game['white']


def record(board, index, name, result):
    final = board.copy()
    for token in result['moves'].split():
        if final.is_game_over() or final.is_repetition(3) or final.is_fifty_moves():
            raise ValueError('Game passed terminal position')
        final.push_uci(token)
    outcome = final.outcome()
    if outcome is None and not (final.is_repetition(3) or final.is_fifty_moves()):
        raise ValueError('Unfinished game')
    score = outcome.result() if outcome else '1/2-1/2'
    points = 0.5 if score == '1/2-1/2' else int((score == '1-0') == (result['white'] == 0))
    if points != result['score']:
        raise ValueError('Score mismatch')
    game = chess.pgn.Game.from_board(final)
    players = ['Crownforge ' + name, 'Stockfish 19']
    game.headers.update(Event='Crownforge decision replay', Result=score, Round=str(index),
                        White=players[result['white']], Black=players[1 - result['white']],
                        ReplayedPlies=str(len(board.move_stack)), NodesPerMove=str(NODES),
                        Termination=result['termination'])
    node = game
    for _ in board.move_stack:
        node = node.next()
    if board.move_stack:
        node.comment = 'Engine play begins here. Earlier moves reproduce the original game.'
    checked = chess.pgn.read_game(io.StringIO(str(game)))
    if (checked is None or checked.errors or list(checked.mainline_moves()) != final.move_stack
            or checked.end().board().fen() != final.fen()):
        raise ValueError('Failed PGN replay')
    return str(game)


def run(binaries, destination):
    hashes = [digest(b) for b in binaries]
    if hashes[2] != STOCKFISH or len(set(hashes)) != 3:
        raise ValueError('Expected two different Crownforge builds and Stockfish 19')
    games, rows = [], []
    for index, board, white in load_cases():
        for i, name in enumerate(['prior', 'candidate']):
            with ExitStack() as stack:
                engine, ref = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(b.resolve())))
                               for b in (binaries[i], binaries[2])]
                configure(engine)
                settings = configure(ref, True)
                choices = {}
                for n in [10_000, NODES, 50_000]:
                    reply = engine.play(board, chess.engine.Limit(nodes=n), game=object())
                    choices[str(n)] = board.san(reply.move)
                result = play([engine, ref], board, white, chess.engine.Limit(nodes=NODES))
                first = board.san(board.parse_uci(result['moves'].split()[0]))
                if first != choices[str(NODES)]:
                    raise ValueError('Inconsistent decision')
                games.append(record(board, index, name, result))
                print(index, name, choices, result['score'], result['termination'], flush=True)
                rows.append(dict(index=index, version=name, fen=board.fen(), choices=choices,
                                 replayed_plies=len(board.move_stack), **result))
    report = dict(sha256=hashes, nodes=NODES, reference=settings, games=rows)
    destination.with_suffix('.json').write_text(json.dumps(report, indent=2) + '\n')
    destination.with_suffix('.pgn').write_text('\n\n'.join(games) + '\n')


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('binary', nargs=3, type=Path, help='Prior, candidate, Stockfish 19')
    parser.add_argument('output', type=Path, help='Output stem for PGN and JSON')
    args = parser.parse_args()
    run(args.binary, args.output)
