"""Offline follow-up. No network and no match scheduling. Use the build directory."""
from argparse import ArgumentParser
from contextlib import ExitStack
from hashlib import sha256
import io
import json
from pathlib import Path
import sys

import chess
import chess.engine
import chess.pgn

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parents[1] / 'scripts'))
from gauntlet import configure, digest

KEYS = "e52f88b0f35f9dd743b2af4d93c0c0a4ff59b4b9000f14b3b591f0169bc597a5"


def diagram(row):
    kind, group, file, wk, bk, unit, start, n = row
    b = chess.Board(None)
    squares = [file + (32 if group == 0 else 40), file + (33 if group == 1 else 41), wk, bk, unit]
    for square, symbol in zip(squares, "PPKk" + " nbr"[kind], strict=True):
        b.set_piece_at(square, chess.Piece.from_symbol(symbol))
    move = chess.Move(start, start + 8)
    if not b.is_valid() or b.is_check() or not b.is_legal(move):
        raise ValueError("Bad diagram")
    b.push(move)
    if b.legal_moves.count() != n:
        raise ValueError("Wrong defense count")
    b.pop()
    return b, move


def proof(engine, b, nodes, force=None, reference=False):
    options = {"root_moves": [force]} if force else {}
    result = engine.analyse(b, chess.engine.Limit(nodes=nodes), game=object(), **options)
    move = result['pv'][0]
    if not b.is_legal(move) or (force and move != force):
        raise ValueError("Illegal or incorrect root")
    if result["nodes"] < 1 or (not reference and result["nodes"] > nodes):
        raise ValueError("Invalid budget")
    b.variation_san(result['pv'])
    return dict(move=move.uci(), cp=result["score"].relative.score(mate_score=5000),
                depth=result["depth"], used=result["nodes"])


def tactics(players, keys, nodes):
    groups, changed = {}, []
    positions = set()
    for row in keys:
        b, target = diagram(row)
        if b.board_fen() in positions:
            raise ValueError("Repeated exercise")
        positions.add(b.board_fen())
        group = " nbr"[row[0]] + str(row[1])
        values = [proof(p, b, nodes) for p in players]
        left, right = [record["move"] == target.uci() for record in values]
        groups.setdefault(group, [0, 0, 0, 0])[int(left)+2*int(right)] += 1
        if left != right:
            changed.append(dict(fen=b.fen(), key=target.uci(), searches=values))
    return dict(nodes=nodes, groups=groups, totals=list(map(sum, zip(*groups.values()))), changes=changed)


def history(selection):
    games = {}
    for name, sha in selection["sha256"].items():
        source = ROOT.parent / name
        if digest(source) != sha:
            raise ValueError("Source archive changed")
        with io.StringIO(source.read_text()) as stream:
            index = 0
            while game := chess.pgn.read_game(stream):
                if game.errors or game.headers["Result"] == "*":
                    raise ValueError("Invalid PGN")
                index += 1
                games[(name, index)] = game
    for row in selection['cases']:
        g = games[(row['name'], row['ordinal'])]
        b = g.board()
        for m in list(g.mainline_moves())[:row['ply']-1]:
            b.push(m)
        if b.fen() != row['fen'] or g.headers["Round"] != row["round"]:
            raise ValueError("Wrong decision")
        yield row, b


def decisions(players, teacher, selection):
    results = []
    for row, b in history(selection):
        searches = [proof(e, b, 40000) for e in players]
        best = proof(teacher, b, 110000, reference=True)
        cp = {}
        for record in searches:
            move = record["move"]
            if move not in cp:
                cp[move] = proof(teacher, b, 110000, b.parse_uci(move), reference=True)
        delta = cp[searches[1]["move"]]["cp"] - cp[searches[0]["move"]]["cp"]
        results.append(dict(position=row, searches=searches, reference=best, forced=cp, difference=delta))
    return results


def run(directory, reference):
    binaries = [directory / name for name in ("clean-uci", "trial-uci")]
    hashes = [digest(b) for b in binaries]
    if len(set(hashes)) != 2:
        raise ValueError("Repeated engine")
    with ExitStack() as stack:
        players = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(
            str(p.resolve()), timeout=90)) for p in binaries]
        for p in players:
            configure(p)
        if reference:
            audit = json.loads((ROOT.parent / "threats/verified.json").read_text())
            if digest(reference) != audit["sha256"]:
                raise ValueError("Unexpected reference")
            teacher = stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(reference.resolve()), timeout=90))
            if configure(teacher, True) != audit["reference"]:
                raise ValueError("Wrong reference configuration")
            chosen = json.loads((ROOT / "selection.json").read_text())
            return dict(engines=hashes, teacher=audit["sha256"], cases=decisions(players, teacher, chosen))
        keys = json.loads((directory / "keys.json").read_text())
        if len(keys) != 2304 or sha256(bytes(x for k in keys for x in k)).hexdigest() != KEYS:
            raise ValueError("Wrong sample")
        return dict(engines=hashes, sample=KEYS, trials=[tactics(players, keys, n) for n in (500,4000)])


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("build", type=Path)
    parser.add_argument("--reference", type=Path, help="Run the separate archive comparison instead of promotions")
    args = parser.parse_args()
    print(json.dumps(run(args.build, args.reference), indent=2))
