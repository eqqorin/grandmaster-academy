"""Compare the third choices at 16x under the same 440k-node forced search."""
import json
from pathlib import Path
import sys

from deepen import configure, digest, positions, root, search
import chess.engine


def rescore(teacher):
    source = root / 'deepen.json'
    deeper = json.loads(source.read_text())
    if digest(teacher) != deeper["inputs"][2]:
        raise ValueError("Unexpected teacher")
    boards = dict(positions())
    extra = []
    with chess.engine.SimpleEngine.popen_uci(str(teacher.resolve()), timeout=90) as engine:
        configure(engine, True)
        for row in deeper["decisions"]:
            third = row["trial"][-1]["choice"]
            if third in (row["played"]["choice"], row["alternative"]["choice"]):
                continue
            key = row["round"], row["ply"]
            b, played, _ = boards[key]
            if played != row["played"]["choice"]:
                raise ValueError("Mismatched played move")
            other = search(engine, b, 440000, third)
            extra.append(dict(round=key[0], ply=key[1], third=other,
                              gain_over_played=other["score"] - row["played"]["score"],
                              gap_to_alternative=row["alternative"]["score"] - other["score"]))
    return dict(source=digest(source), choices=extra)


if __name__ == "__main__":
    print(json.dumps(rescore(Path(sys.argv[1])), indent=2))
