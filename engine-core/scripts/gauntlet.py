"""Offline paired UCI screening. Write auditable games and per-engine timing, never deploy."""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
import hashlib
import json
from pathlib import Path
import time

import chess
import chess.engine
import chess.pgn


BOOK = Path(__file__).resolve().parents[1] / 'book' / 'balanced8.pgn'


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def suite(offset, count, book=BOOK):
    starts, seen = [], set()
    with book.open() as stream:
        while len(starts) < offset + count:
            game = chess.pgn.read_game(stream)
            if game is None:
                raise ValueError('Not enough distinct openings')
            board = game.end().board()
            if (game.errors or game.board().fen() != chess.STARTING_FEN
                    or len(board.move_stack) != 16 or board.is_game_over() or board.is_check()
                    or board.board_fen() in seen or abs(int(game.headers.get('WhiteCP', '999'))) > 35):
                raise ValueError('Invalid or duplicate opening')
            seen.add(board.board_fen())
            starts.append(board)
    return list(enumerate(starts[offset:], offset))


def play(engines, start, white, limit):
    board = start.copy()
    token = object()
    times = [[], []]
    search = []
    nodes, depth = [0, 0], [0, 0]
    # Claim draws on the actual board, without looking one move ahead and
    # forcing a winning player to make a repetition they could avoid.
    while True:
        end = board.outcome()
        if end is not None:
            reason = end.termination.name
            winner = end.winner
            break
        if board.is_fifty_moves() or board.is_repetition(3):
            reason = 'FIFTY_MOVES' if board.is_fifty_moves() else 'THREEFOLD_REPETITION'
            winner = None
            break
        if len(board.move_stack) > 600:
            raise RuntimeError('Unfinished game, no score')
        side = white if board.turn == chess.WHITE else 1 - white
        t = time.perf_counter_ns()
        reply = engines[side].play(board, limit, game=token, info=chess.engine.INFO_BASIC)
        times[side].append(round((time.perf_counter_ns() - t) / 1e6, 2))
        if reply.move not in board.legal_moves:
            raise ValueError(f'Illegal move from engine {side} at {board.fen()}')
        # Preserve missing UCI fields as null. A reported depth of zero means
        # something different from a move with no search information.
        search.append([reply.info.get('nodes'), reply.info.get('depth')])
        nodes[side] += reply.info.get('nodes', 0)
        depth[side] += reply.info.get('depth', 0)
        board.push(reply.move)
    points = 0.5 if winner is None else int(winner == (white == 0))
    return dict(white=white, score=points, termination=reason, nodes=nodes, depth=depth,
                elapsed_ms=times, search=search,
                moves=' '.join(m.uci() for m in board.move_stack[len(start.move_stack):]))


def configure(engine, full_reference=False):
    """Record the UCI settings actually requested from a fresh process."""
    settings = {}
    if 'Threads' in engine.options:
        settings['Threads'] = 1
    if full_reference:
        # Fail closed on a wrapper with unknown level semantics. The runner
        # also records the binary digest and the reported engine name.
        if not engine.id.get('name', '').startswith('Stockfish '):
            raise ValueError('Expected a native Stockfish reference')
        for key in ('Threads', 'Skill Level', 'UCI_LimitStrength', 'EvalFile'):
            if key not in engine.options:
                raise ValueError(f'Missing reference option {key}')
        skill = engine.options['Skill Level']
        if skill.type != 'spin' or skill.max is None or skill.max < 20:
            raise ValueError('Unexpected skill scale')
        if engine.options['UCI_LimitStrength'].type != 'check':
            raise ValueError('Unexpected strength switch')
        settings.update({'Skill Level': skill.max, 'UCI_LimitStrength': False})
    elif 'UCI_LimitStrength' in engine.options and engine.options['UCI_LimitStrength'].default:
        raise ValueError('Opponent must run at full strength')
    engine.configure(settings)
    engine.ping()
    if full_reference:
        return dict(name=engine.id['name'], settings=settings,
                    network=engine.options['EvalFile'].default, ponder=False)
    return None


def paired(config, opening):
    index, board = opening
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(
            str(binary), timeout=60)) for binary in config.binaries]
        configure(engines[0])
        reference = configure(engines[1], config.full_reference)
        games = [play(engines, board, white, config.limit) for white in (index % 2, 1 - index % 2)]
        row = dict(index=index, opening=' '.join(m.uci() for m in board.move_stack),
                   engines=[e.id.get('name') for e in engines], games=games)
        if reference is not None:
            row['reference'] = reference
        return row


def summarize(rows):
    games = [g for row in rows for g in row['games']]
    outcomes = Counter(g['score'] for g in games)
    pairs = Counter(sum(g['score'] for g in row['games']) for row in rows)
    plies = [sum(len(g['elapsed_ms'][side]) for g in games) for side in (0, 1)]
    return dict(wins=outcomes[1], draws=outcomes[0.5], losses=outcomes[0],
                points=outcomes[1] + outcomes[0.5] / 2,
                pair_histogram=[pairs[i / 2] for i in range(5)],
                mean_depth=[round(sum(g['depth'][s] for g in games) / max(1, plies[s]), 2)
                            for s in (0, 1)])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('candidate', type=Path)
    parser.add_argument('opponent', type=Path)
    parser.add_argument('--full-reference', action='store_true',
                        help='Require maximum Stockfish skill, no strength limit and timed play')
    parser.add_argument('--book', type=Path, default=BOOK, help='Verified eight-move PGN suite')
    parser.add_argument('--pairs', type=int, required=True)
    parser.add_argument('--offset', type=int, default=0, help='Zero-based opening index')
    parser.add_argument('--jobs', type=int, default=1)
    parser.add_argument('--out', type=Path, required=True)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--ms', type=int, help='Requested milliseconds per move')
    group.add_argument('--nodes', type=int, help='Fixed nodes per move for internal comparisons')
    args = parser.parse_args()
    if (args.offset < 0 or args.pairs < 1 or not 1 <= args.jobs <= 16
            or (args.ms or args.nodes or 0) < 1):
        parser.error('Expected positive limits and 1–16 jobs')
    if args.full_reference and (args.ms is None or args.jobs != 1):
        parser.error('Full reference matches require --ms and one game at a time')
    args.limit = chess.engine.Limit(nodes=args.nodes) if args.nodes else chess.engine.Limit(time=args.ms / 1000)
    args.binaries = [args.candidate.resolve(), args.opponent.resolve()]
    hashes = list(map(digest, args.binaries))
    if hashes[0] == hashes[1]:
        parser.error('Identical UCI binaries')
    starts = suite(args.offset, args.pairs, args.book)
    rows = []
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open('x') as stream, ThreadPoolExecutor(args.jobs) as pool:
        def emit(row):
            print(json.dumps(row, separators=(',', ':')), file=stream, flush=True)
        emit(dict(pairs=args.pairs, offset=args.offset, jobs=args.jobs, nodes=args.nodes, per_move_search=True,
                  ms=args.ms, full_reference=args.full_reference, book_sha256=digest(args.book), engine_sha256=hashes))
        for row in pool.map(lambda opening: paired(args, opening), starts):
            rows.append(row)
            emit(row)
            print(len(rows), 'pairs', summarize(rows), flush=True)
        emit({'complete': True, **summarize(rows)})


if __name__ == '__main__':
    main()
