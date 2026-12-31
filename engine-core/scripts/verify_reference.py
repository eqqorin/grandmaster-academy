"""Recheck archived native Stockfish pairs and identify every genuine game win."""
from argparse import ArgumentParser
from collections import Counter
import json
from pathlib import Path

import chess
import chess.engine
import chess.pgn

from gauntlet import configure, digest, suite


def check_game(game, start, ordinal, report, settings):
    h = game.headers
    opponents = [f"{name} ({sha[:12]})" for name, sha in zip(report['engines'], report['hashes'], strict=True)]
    if [h["White"], h["Black"]] == opponents:
        color = chess.WHITE
    elif [h["Black"], h["White"]] == opponents:
        color = chess.BLACK
    else:
        raise ValueError("Mismatched player or executable identity")
    expected = {"ReferenceThreads": "1", "ReferenceLimitStrength": "false", "ReferenceSkill": "20",
                "ReferenceNetwork": settings["network"], "Ponder": "false", "OpeningPlies": "16",
                "MoveTimeMs": str(report["requested_ms"]), "Round": str(ordinal)}
    if (game.errors or h.get("NodesPerMove") is not None or game.board().fen() != chess.STARTING_FEN
            or any(h.get(key) != value for key, value in expected.items())):
        raise ValueError("Incorrect game metadata")
    moves = list(game.mainline_moves())
    if moves[:16] != start.move_stack or len(moves) <= 16:
        raise ValueError("Different opening")
    b = chess.Board()
    for move in moves:
        if b.is_game_over() or b.is_fifty_moves() or b.is_repetition(3) or not b.is_legal(move):
            raise ValueError("Illegal or post-terminal move")
        b.push(move)
    result = b.outcome()
    if result:
        reason = result.termination.name.lower().replace("_", " ")
        score = result.result()
    elif b.is_fifty_moves() or b.is_repetition(3):
        reason = "fifty moves" if b.is_fifty_moves() else "threefold repetition"
        score = "1/2-1/2"
    else:
        raise ValueError("No terminal result")
    if h["Result"] != score or h["Termination"] != reason:
        raise ValueError("Wrong result or termination")
    points = 1 if score == "1/2-1/2" else 2 * int((score == "1-0") == color)
    if points == 2 and not b.is_checkmate():
        raise ValueError("Unexpected winning termination")
    return color, points, b


def check_match(pgn, report, book, sha, settings):
    if (digest(pgn) != report["pgn_sha256"] or digest(book) != report["book"]
            or report["hashes"][1] != sha or report["reference"] != settings
            or report["engines"][1] != settings["name"] or report["hashes"][0] == sha
            or not report["engines"][0].startswith("gma-engine-")
            or report["jobs"] != 1 or not report["complete"] or report["requested_ms"] <= 0
            or report["nodes_per_move"] is not None or report["opening_pairs"] < 1):
        raise ValueError("Wrong match identities, settings or completeness")
    histogram = [0] * 5
    totals = Counter()
    wins = []
    with pgn.open() as src:
        for index, start in suite(report["offset"], report["opening_pairs"], book):
            colors = set()
            pair = 0
            for _ in range(2):
                game = chess.pgn.read_game(src)
                if game is None:
                    raise ValueError("Missing game")
                color, points, b = check_game(game, start, index + 1, report, settings)
                colors.add(color)
                pair += points
                totals[("losses", "draws", "wins")[points]] += 1
                if points == 2:
                    wins.append(dict(round=index+1, color=chess.COLOR_NAMES[color],
                                     plies=b.ply(), final_fen=b.fen(), last=b.peek().uci()))
            if len(colors) != 2:
                raise ValueError("Colors not reversed")
            histogram[pair] += 1
        if chess.pgn.read_game(src) is not None:
            raise ValueError("Extra games")
    if (any(report[k] != totals[k] for k in ("wins", "draws", "losses"))
            or report["pair_histogram"] != histogram
            or report["points"] != totals["wins"] + totals["draws"]/2):
        raise ValueError("Summary disagrees with independent replay")
    return dict(pgn=pgn.name, pgn_sha256=report["pgn_sha256"], candidate=report["hashes"][0],
                requested_ms=report["requested_ms"], pairs=report["opening_pairs"], wins=wins,
                draws=totals["draws"], losses=totals["losses"])


def verify(teacher, reports, books):
    sha = digest(teacher)
    with chess.engine.SimpleEngine.popen_uci(str(teacher.resolve()), timeout=60) as engine:
        settings = configure(engine, True)
    by_hash = {digest(b): b for b in books}
    matches = []
    seen = set()
    for path in reports:
        for tag, record in json.loads(path.read_text()).items():
            if not record.get("reference"):
                continue
            if record["pgn_sha256"] in seen:
                raise ValueError("Duplicate match")
            seen.add(record["pgn_sha256"])
            matches.append(check_match(path.with_name(tag + ".pgn"), record,
                                       by_hash[record["book"]], sha, settings))
    if not matches:
        raise ValueError("No full reference games found")
    return dict(reference=settings, sha256=sha, games=2*sum(m["pairs"] for m in matches),
                wins=sum(len(m["wins"]) for m in matches), draws=sum(m["draws"] for m in matches),
                losses=sum(m["losses"] for m in matches), matches=matches)


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("--teacher", type=Path, required=True)
    p.add_argument("--book", type=Path, action="append", required=True)
    p.add_argument("summary", type=Path, nargs="+")
    args = p.parse_args()
    print(json.dumps(verify(args.teacher, args.summary, args.book), indent=2))
