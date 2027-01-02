"""Generate the archived test lines in a temporary native build, outside the site."""
from hashlib import sha256
import io
import json
from pathlib import Path
import sys

import chess.pgn

root = Path(__file__).resolve().parent
with Path(sys.argv[1]).open("x") as out:
    for cohort in json.loads(Path(sys.argv[2]).read_text()).values():
        changes = {(r["source"], r["round"], r["ply"]): r
                   for r in cohort["proposals"]["changes"]}
        for name, digest in cohort["digests"].items():
            source = root.parent / name
            data = source.read_bytes()
            if sha256(data).hexdigest() != digest:
                raise ValueError("Wrong source archive")
            stream = io.StringIO(data.decode())
            while game := chess.pgn.read_game(stream):
                if game.errors or not game.end().board().is_checkmate():
                    raise ValueError("Invalid game")
                b = game.board()
                side = game.headers["White"].startswith("gma-engine-")
                print("start", file=out)
                for ply, m in enumerate(game.mainline_moves(), 1):
                    fen = b.fen()
                    if b.turn == side and ply > 16:
                        proposal = m.uci()
                        change = changes.get((source.stem, int(game.headers["Round"]), ply))
                        expected = change["second"] if change else proposal
                        print(fen, proposal, expected, sep="|", file=out)
                    else:
                        print(fen, file=out)
                    b.push(m)
