"""Generate disjoint offline development openings from engine play only."""
import argparse
from pathlib import Path
from random import Random

import chess
import chess.engine
import chess.pgn

from gauntlet import BOOK, configure, digest


def fingerprint(board):
    return (board.board_fen(), board.turn)


def exclude(paths):
    starts = set()
    for path in paths:
        with path.open() as stream:
            while (game := chess.pgn.read_game(stream)) is not None:
                if game.errors or game.board().fen() != chess.STARTING_FEN:
                    raise ValueError("Invalid prior suite")
                b = game.board()
                for ply, move in enumerate(game.mainline_moves(), 1):
                    b.push(move)
                    if ply in (8, 16):
                        starts.add(fingerprint(b))
                if len(b.move_stack) != 16:
                    raise ValueError("Expected exactly eight moves per side")
    return starts


def sample(engine, rng, excluded):
    """Vary early choices, narrow the range of alternatives near the handoff."""
    b, token = chess.Board(), object()
    for ply in range(16):
        lines = engine.analyse(b, chess.engine.Limit(nodes=1800), multipv=4, game=token)
        choices = []
        for line in lines:
            cp = line["score"].white().score()
            if cp is None or abs(cp) > (75 if ply < 10 else 55):
                continue
            move = line["pv"][0]
            if move not in b.legal_moves:
                raise ValueError("Illegal opening move")
            if move not in choices:
                choices.append(move)
        if not choices:
            return None
        b.push(rng.choice(choices))
        if b.is_game_over() or b.is_repetition(2):
            return None
        if ply + 1 in (8, 16) and fingerprint(b) in excluded:
            return None
    if b.is_check():
        return None
    # New game resets the teacher's table before judging the endpoint.
    cp = engine.analyse(b, chess.engine.Limit(nodes=24000), game=object())["score"].white().score()
    if cp is None or abs(cp) > 35:
        return None
    return b, cp


def build(teacher, out, prior, seed, count):
    rng = Random(seed)
    excluded = exclude([BOOK, *prior])
    teacher_hash = digest(teacher)
    with out.open("x") as dest, chess.engine.SimpleEngine.popen_uci(
            str(teacher.resolve()), timeout=60) as engine:
        settings = configure(engine, True)
        print(settings, teacher_hash, flush=True)
        accepted = 0
        for attempt in range(1, count * 150 + 1):
            result = sample(engine, rng, excluded)
            if result is None:
                continue
            b, score = result
            accepted += 1
            game = chess.pgn.Game.from_board(b)
            game.headers.update(Event="Crownforge synthetic development openings",
                                Round=str(accepted), WhiteCP=str(score), Seed=str(seed),
                                Attempt=str(attempt), TeacherSHA256=teacher_hash)
            if accepted > 1:
                print(file=dest)
            print(game, file=dest, flush=True)
            excluded.add(fingerprint(b))
            while len(b.move_stack) > 8:
                b.pop()
            excluded.add(fingerprint(b))
            if accepted % 8 == 0:
                print(accepted, "accepted from", attempt, "attempts", flush=True)
            if accepted == count:
                return
    raise ValueError("Insufficient distinct openings")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--teacher", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--avoid", type=Path, action="append", default=[])
    parser.add_argument("--seed", type=int, required=True)
    parser.add_argument("--count", type=int, required=True)
    args = parser.parse_args()
    if args.count < 1:
        parser.error("Count must be positive")
    build(args.teacher, args.out, args.avoid, args.seed, args.count)
    print(digest(args.out))
