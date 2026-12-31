"""Audit the study plans against raw game logs and the generated mate stream."""
from argparse import ArgumentParser
from collections import Counter
import json
from pathlib import Path
import sys

import chess.pgn

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from gauntlet import digest, suite
from archive_match import archive
from match_report import report
from research_openings import exclude, BOOK
from check_quiet import select


STUDY = Path(__file__).resolve().parent
BOOK2 = STUDY.parent / 'forks/development.pgn'
TRIALS = [
    ('coord', 'external', 62, 10, 0, 150),
    ('coord', 'quick', 72, 24, 12000, 0),
    ('coord', 'correct', 96, 12, 12000, 0),
    ('proof', 'external', 108, 6, 0, 150),
    ('proof', 'quick', 114, 8, 8000, 0),
    ('shorter', 'external', 122, 6, 0, 150),
    ('shorter', 'quick', 114, 8, 8000, 0),
]


def games(data, dest, paths):
    other = exclude([BOOK, STUDY.parent / 'expansion/development.pgn'])
    seen = exclude([BOOK2])
    if len(seen) != 256 or seen & other or len(suite(0, 128, BOOK2)) != 128:
        raise ValueError("Book overlap or missing opening")
    hashes = {k: digest(file) for k, file in paths.items()}
    if len(set(hashes.values())) != len(hashes):
        raise ValueError("Duplicate binaries")
    results = {}
    for candidate, opponent, start, count, nodes, ms in TRIALS:
        tag = f"{candidate}-{opponent}"
        src = data / (tag + '.jsonl')
        pgn = data / (tag + '.pgn')
        record = report(src, BOOK2)
        if (pgn.read_text() != archive(src, BOOK2)
                or record['hashes'] != [hashes[candidate], hashes[opponent]]
                or record['offset'] != start or record['opening_pairs'] != count
                or not record['complete'] or bool(record['reference']) != bool(ms)
                or (record['requested_ms'] or 0) != ms or (record['nodes_per_move'] or 0) != nodes
                or record['jobs'] != (1 if ms else 2)):
            raise ValueError("Mismatch for " + tag)
        plies = 0
        endings = Counter()
        with pgn.open() as stream:
            while game := chess.pgn.read_game(stream):
                b = game.board()
                for mv in game.mainline_moves():
                    if not b.is_legal(mv):
                        raise ValueError("Illegal move")
                    b.push(mv)
                    plies += 1
                if game.errors or b.result(claim_draw=True) != game.headers['Result'] or game.headers['Result'] == '*':
                    raise ValueError("Unfinished or incorrect result")
                endings[game.headers['Termination']] += 1
        if sum(endings.values()) != 2 * count:
            raise ValueError('Missing game')
        record.update(terminations=dict(endings), plies=plies, pgn_sha256=digest(pgn))
        results[tag] = record
        copy = dest / pgn.name
        if copy != pgn:
            with copy.open('xb') as out:
                out.write(pgn.read_bytes())
    with (dest / 'matches.json').open('x') as out:
        print(json.dumps(results, indent=2), file=out)


def sweep(data, dest):
    stream = data / 'quiet-all.bin'
    merged = stream.read_bytes()
    source = bytearray()
    groups = []
    for num in range(40, 47):
        raw = data / f'quiet-{num}.bin'
        part = raw.read_bytes()
        source.extend(part)
        total, solved, replies, multiple = map(int, (data / f'quiet-{num}.out').read_text().split())
        if (len(part) != 10 * solved or sum(part[9::10]) != replies or
                any(k != num for k in part[1::10]) or sum(n > 1 for n in part[9::10]) != multiple):
            raise ValueError("Mismatched exercise totals")
        groups.append(dict(king=chess.square_name(num), examined=total, accepted=solved,
                           replies=replies, multiple_replies=multiple, sha256=digest(raw)))
    if source != merged:
        raise ValueError("Wrong concatenation")
    counts, families, _ = select(merged, 384, 46219)
    summary = {key: sum(g[key] for g in groups)
               for key in ['examined', 'accepted', 'replies', 'multiple_replies']}
    summary.update(sha256=digest(stream), families=families, by_reply_count=dict(sorted(counts.items())),
                   groups=groups)
    with (dest / 'sweep.json').open('x') as out:
        print(json.dumps(summary, indent=2), file=out)


if __name__ == '__main__':
    p = ArgumentParser(description=__doc__)
    p.add_argument('data', type=Path)
    p.add_argument('dest', type=Path)
    for item in ['coord', 'quick', 'correct', 'proof', 'shorter', 'external']:
        p.add_argument('--'+item, type=Path, required=True)
    a = vars(p.parse_args())
    data, dest = a.pop('data'), a.pop('dest')
    games(data, dest, a)
    sweep(data, dest)
