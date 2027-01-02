"""Identify early defensive failures in archived offline engine games."""
import argparse
import json
from pathlib import Path

import chess
import chess.engine
import chess.pgn

from gauntlet import configure, digest


def analyze(engine, b, nodes, move=None):
    r = engine.analyse(b, chess.engine.Limit(nodes=nodes), game=object(),
                       root_moves=[move] if move else None)
    if not r["pv"] or (move and r["pv"][0] != move):
        raise ValueError("Reference did not honor forced move")
    return r["score"].relative.score(mate_score=5000), r["pv"]


def first_slip(engine, game):
    """One example at most per loss. Keep each reference comparison independent."""
    h = game.headers
    side = chess.WHITE if h["White"].startswith("gma-engine-") else chess.BLACK
    if (not h["White" if side else "Black"].startswith("gma-engine-")
            or not h["Black" if side else "White"].startswith("Stockfish ")
            or game.errors or h["Result"] == "*" or h["OpeningPlies"] != "16"
            or game.end().board().result(claim_draw=True) != h["Result"]):
        raise ValueError("Expected a finished reference game")
    if h["Result"] != ("0-1" if side else "1-0"):
        return None
    b = game.board()
    for ply, move in enumerate(game.mainline_moves()):
        if ply >= 72:
            break
        if ply >= 16 and b.turn == side and len(list(b.legal_moves)) > 1:
            pos = b.copy(stack=False)
            estimate, line = analyze(engine, pos, 6000)
            if estimate < -450:
                break
            if estimate >= -160 and line[0] != move:
                forced, _ = analyze(engine, pos, 6000, move)
                if estimate - forced >= 55 and forced < -70:
                    best, pv = analyze(engine, pos, 110000)
                    played, response = analyze(engine, pos, 110000, move)
                    if pv[0] != move and best >= -150 and best - played >= 90 and played < -80:
                        return dict(round=h["Round"], fen=b.fen(), ply=ply+1, move=b.san(move),
                                    suggestion=b.san(pv[0]), best_cp=best, played_cp=played,
                                    reply=b.variation_san(response[:6]), alternative=b.variation_san(pv[:6]))
        b.push(move)
    return None


def collect(teacher, games):
    with chess.engine.SimpleEngine.popen_uci(str(teacher.resolve()), timeout=60) as engine:
        ref = configure(engine, True)
        decisions = []
        total = 0
        for path in games:
            with path.open() as stream:
                while (game := chess.pgn.read_game(stream)) is not None:
                    total += 1
                    slip = first_slip(engine, game)
                    if slip:
                        decisions.append(slip)
        return {"reference": ref, "sha256": digest(teacher), "games": total,
                "sources": {path.name: digest(path) for path in games}, "decisions": decisions}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--teacher", type=Path, required=True)
    parser.add_argument("games", type=Path, nargs="+")
    args = parser.parse_args()
    print(json.dumps(collect(args.teacher, args.games), indent=2))
