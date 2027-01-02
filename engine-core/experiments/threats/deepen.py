"""Recheck every early flag with deeper forced lines and fresh full-history searches."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
import chess.pgn

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root.parents[1] / "scripts"))
from gauntlet import configure, digest


def positions():
    pgn = root / "protected-external.pgn"
    raw = root / "protected-external.jsonl"
    manifest = json.loads((root / "matches.json").read_text())["protected-external"]
    if digest(raw) != manifest["log_sha256"] or digest(pgn) != manifest["pgn_sha256"]:
        raise ValueError("Changed archive")
    pairs = [json.loads(row) for row in raw.read_text().splitlines()][1:-1]
    with pgn.open() as stream:
        for pair in pairs:
            for g in pair["games"]:
                game = chess.pgn.read_game(stream)
                if (game.errors or int(game.headers["Round"]) != pair["index"] + 1
                        or not game.headers[("White", "Black")[g["white"]]].startswith("gma-engine-")):
                    raise ValueError("Wrong game record")
                b = game.board()
                for i, m in enumerate(game.mainline_moves()):
                    if i >= 16 and i % 2 == g["white"]:
                        offset = i - 16
                        if m.uci() != g["moves"].split()[offset]:
                            raise ValueError("Move log mismatch")
                        yield (game.headers["Round"], i+1), (b.copy(), b.san(m), g["search"][offset])
                    b.push(m)


def search(engine, b, limit, move=None):
    options = {"root_moves": [b.parse_san(move)]} if move else {}
    row = engine.analyse(b, chess.engine.Limit(nodes=limit), game=object(), **options)
    played = b.san(row["pv"][0])
    if move and played != move:
        raise ValueError("Forced move ignored")
    return dict(requested=limit, used=row["nodes"], depth=row["depth"], choice=played,
                score=row["score"].relative.score(mate_score=5000), pv=b.variation_san(row["pv"][:8]))


def run(ref, trial):
    flagged = json.loads((root / "slips.json").read_text())
    saved = json.loads((root / "matches.json").read_text())["protected-external"]
    if [digest(trial), digest(ref)] != saved["hashes"] or flagged["sha256"] != digest(ref):
        raise ValueError("Use the original binaries for this comparison")
    records = dict(positions())
    if len(records) != saved["turns"][0]:
        raise ValueError("Wrong turn count")
    results = []
    with ExitStack() as stack:
        teacher, candidate = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(
            str(p.resolve()), timeout=90)) for p in [ref, trial]]
        configure(teacher, True)
        configure(candidate)
        for flag in flagged["decisions"]:
            key = (flag["round"], flag["ply"])
            b, played, (nodes, depth) = records.pop(key)
            if b.fen() != flag["fen"] or played != flag["move"] or not nodes:
                raise ValueError("Unmatched decision")
            better = flag["suggestion"]
            left, right = [search(teacher, b, 440000, m) for m in (played, better)]
            retries = [search(candidate, b, nodes * factor) for factor in (1, 4, 16)]
            results.append(dict(round=key[0], ply=key[1], original_depth=depth,
                                played=left, alternative=right, gap=right["score"]-left["score"],
                                trial=retries))
            print(key, results[-1]["gap"], played, better, [r["choice"] for r in retries],
                  file=sys.stderr, flush=True)
    return dict(inputs=[digest(root/"slips.json"), *saved["hashes"]], decisions=results)


if __name__ == "__main__":
    print(json.dumps(run(*map(Path, sys.argv[1:])), indent=2))
