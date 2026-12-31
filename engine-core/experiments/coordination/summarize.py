"""Check the three complete native search results against the same binary stream."""
from argparse import ArgumentParser
from collections import Counter
import json
from pathlib import Path
import sys

import chess

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from gauntlet import digest
from check_quiet import forces


def summarize(stream, trials):
    size = stream.stat().st_size
    if size == 0 or size % 10:
        raise ValueError("Invalid exercise stream")
    summary = []
    for trial in trials:
        total, hits, mates, nodes, peak = json.loads((trial/'full.json').read_text())
        if not 0 <= mates <= hits <= total == size // 10 or not 0 < peak <= 4000 or not total <= nodes <= peak*total:
            raise ValueError("Inconsistent count or budget")
        missed = Counter()
        examples = []
        with (trial/'misses.log').open() as rows:
            for line in rows:
                fen, chosen, reported, used = line.strip().rsplit(' ', 3)
                if not 0 < int(used) <= 4000:
                    raise ValueError("Inconsistent miss budget")
                missed[reported] += 1
                if len(examples) < 5 and trial.name != 'engine-core':
                    pos = chess.Board(fen)
                    key, = [m for m in pos.legal_moves if forces(pos, m) > 0]
                    examples.append(dict(fen=fen, returned=chosen, mate=reported, key=key.uci()))
        if sum(missed.values()) != total - mates:
            raise ValueError("Incorrect count of misses")
        summary.append(dict(arm=trial.name, cases=total, key=hits, mate_in_two=mates,
                            total_nodes=nodes, max_nodes=peak, other_reports=dict(sorted(missed.items())),
                            sample_misses=sorted(examples, key=lambda e: e['fen'])))
    return dict(stream=digest(stream), nodes_per_search=4000, trials=summary)


if __name__ == '__main__':
    p = ArgumentParser(description=__doc__)
    p.add_argument('stream', type=Path)
    p.add_argument('trials', type=Path, nargs=3)
    a = p.parse_args()
    print(json.dumps(summarize(a.stream, a.trials), indent=2))
