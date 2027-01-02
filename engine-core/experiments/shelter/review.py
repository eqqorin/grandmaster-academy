"""Screen moves 9 through 23 in all 16 games, then review the largest early drop in each."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.pgn
import chess.engine

source = Path("engine-core/experiments/approach")
sys.path.insert(0, str(source.resolve()))
from sample import configure, digest, search


def decisions():
    manifest = json.loads((source/"matches.json").read_text())["approach-external"]
    pgn, log = [source / ("approach-external." + ext) for ext in ("pgn","jsonl")]
    if digest(pgn) != manifest["pgn_sha256"] or digest(log) != manifest["log_sha256"]:
        raise ValueError("Inputs changed")
    with pgn.open() as stream:
        for pair in list(map(json.loads, log.read_text().splitlines()))[1:-1]:
            for record in pair["games"]:
                game = chess.pgn.read_game(stream)
                c = record["white"]
                if (game.errors or int(game.headers["Round"]) != pair["index"] + 1
                        or not game.headers[("White","Black")[c]].startswith("gma-engine-")
                        or [m.uci() for m in game.mainline_moves()] !=
                        (pair["opening"]+" "+record["moves"]).split()):
                    raise ValueError("Game log mismatch")
                b, positions = game.board(), []
                for i,m in enumerate(game.mainline_moves()):
                    if i >= 46:
                        break
                    if i >= 16 and i % 2 == c:
                        positions.append((b.copy(),b.san(m),record["search"][i-16]))
                    b.push(m)
                yield pair["index"]+1, ("White","Black")[c], positions
        if chess.pgn.read_game(stream):
            raise ValueError("Extra games")


def scan(ref,trial,control):
    m = json.loads((source/"matches.json").read_text())["approach-external"]
    hs = list(map(digest,(trial,ref,control)))
    if hs != json.loads((source/"screen.json").read_text())["engines"][1:] + [
            json.loads((source/"screen.json").read_text())["engines"][0]]:
        raise ValueError(hs)
    with ExitStack() as stack:
        sf, a, b = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(
            str(path.resolve()), timeout=90)) for path in [ref,trial,control]]
        if configure(sf,True) != m["reference"]:
            raise ValueError("Reference mismatch")
        configure(a)
        configure(b)
        results = []
        for rnd, color, turns in decisions():
            rows = []
            for board,move,(nodes,depth) in turns:
                free = search(sf,board,48000)
                forced = free if free["choice"] == move else search(sf,board,48000,move)
                rows.append(dict(ply=board.ply()+1, played=move, nodes=nodes, depth=depth,
                                 free=free, restricted=forced, gap=free["score"]-forced["score"]))
            # Select one per game. Restrict to positions estimated at -1.50 pawns or better.
            candidates = [i for i,x in enumerate(rows) if x["free"]["score"] >= -150
                          and x["gap"] >= 50 and x["played"] != x["free"]["choice"]]
            review = None
            if candidates:
                i = max(candidates, key=lambda k:rows[k]["gap"])
                board,move,(nodes,depth) = turns[i]
                opts = [move,rows[i]["free"]["choice"]]
                lines = [search(sf,board,480000,opt) for opt in opts]
                replies = [search(a,board,nodes*f) for f in (1,4,16)]
                default = search(b,board,nodes)
                review = dict(ply=board.ply()+1, fen=board.fen(), restricted=lines,
                              gap=lines[1]["score"]-lines[0]["score"], trial=replies, default=default)
            results.append(dict(round=rnd, color=color, screen=rows, review=review))
            print(rnd,color,len(turns),None if not review else (review["ply"],opts,
                  review["gap"],[r["choice"] for r in replies],default["choice"]),file=sys.stderr,flush=True)
        if len(results)!=16 or len({(x["round"],x["color"]) for x in results})!=16:
            raise ValueError("Coverage")
    return dict(inputs=[m["pgn_sha256"],m["log_sha256"],*hs],games=results)


if __name__ == "__main__":
    print(json.dumps(scan(*map(Path,sys.argv[1:])),indent=2))
