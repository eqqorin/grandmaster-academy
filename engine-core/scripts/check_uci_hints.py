"""Check UCI reset isolation and the cost of revisiting successive positions."""
from argparse import ArgumentParser
from contextlib import ExitStack
import json
from pathlib import Path

import chess
import chess.engine
import chess.pgn

from gauntlet import configure, digest


def sample(engine, board, depth, token):
    info = engine.analyse(board, chess.engine.Limit(depth=depth), game=token)
    if info["depth"] != depth or not info["pv"]:
        raise ValueError("Expected a completed search with a legal principal variation")
    line = board.copy()
    for move in info["pv"]:
        if move not in line.legal_moves:
            raise ValueError("Illegal principal variation")
        line.push(move)
    return dict(nodes=info["nodes"], best=info["pv"][0].uci(),
                cp=info["score"].relative.score(mate_score=30000),
                pv=[m.uci() for m in info["pv"]])


def compare(binary, games, depth):
    rows = []
    with ExitStack() as stack:
        cold, warm = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(
            str(binary.resolve()), timeout=90)) for _ in range(2)]
        for engine in (cold, warm):
            configure(engine)
        stream = stack.enter_context(games.open())
        while (game := chess.pgn.read_game(stream)) is not None:
            if (game.errors or game.headers.get("OpeningPlies") != "16"
                    or game.board().fen() != chess.STARTING_FEN
                    or any(not game.headers[c].startswith("gma-engine-") for c in ("White", "Black"))):
                raise ValueError("Expected only Crownforge self-play with eight-move openings")
            token = object()
            b = game.board()
            turns = []
            for ply, move in enumerate(game.mainline_moves()):
                if ply > 23:
                    break
                if ply >= 16 and ply % 2 == len(rows) % 2:
                    fresh = sample(cold, b, depth, object())
                    prior = sample(warm, b, depth, token)
                    if not turns and fresh != prior:
                        raise ValueError("A game reset did not reproduce the cold result")
                    turns.append(dict(ply=ply, cold=fresh, warm=prior))
                b.push(move)
            if len(turns) != 4 or sample(warm, b, depth, object()) != sample(cold, b, depth, object()):
                raise ValueError("Short test game or cross-game carryover")
            rows.append(turns)
    if not rows:
        raise ValueError("No test games")
    data = [turn for game in rows for turn in game[1:]]
    return dict(engine=digest(binary), archive=digest(games), depth=depth, games=len(rows),
                reset_checks=len(rows)*2, comparisons=len(data),
                cold_nodes=sum(row["cold"]["nodes"] for row in data),
                warm_nodes=sum(row["warm"]["nodes"] for row in data),
                changed_moves=sum(row["cold"]["best"] != row["warm"]["best"] for row in data),
                changed_searches=sum(row["cold"] != row["warm"] for row in data))


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("binary", type=Path)
    parser.add_argument("games", type=Path)
    parser.add_argument("--depth", type=int, default=6)
    args = parser.parse_args()
    print(json.dumps(compare(args.binary, args.games, args.depth), indent=2))
