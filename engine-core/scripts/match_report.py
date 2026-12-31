"""Replay a paired trial and report the observed score, timings and identities."""
import argparse
import json
from pathlib import Path
from statistics import median

from archive_match import archive
from gauntlet import BOOK


def report(path, book=BOOK):
    # Refuse incomplete games, illegal moves, incorrect colors or false scores.
    archive(path, book)
    with path.open() as stream:
        header, *rows, summary = [json.loads(line) for line in stream]
    timings = [[], []]
    for pair in rows:
        for game in pair['games']:
            length = len(game['moves'].split())
            counts = [length // 2] * 2
            counts[game['white']] += length % 2
            for side, count in enumerate(counts):
                times = game['elapsed_ms'][side]
                if len(times) != count or any(not 0 <= t < float('inf') for t in times):
                    raise ValueError('Timing data disagrees with replayed game length')
                timings[side].extend(times)
    histogram = summary['pair_histogram']
    return dict(
        engines=rows[0]['engines'],
        hashes=header['engine_sha256'],
        reference=rows[0].get('reference'),
        book=header['book_sha256'],
        offset=header['offset'],
        opening_pairs=header['pairs'],
        jobs=header['jobs'],
        requested_ms=header.get('ms'),
        nodes_per_move=header.get('nodes'),
        median_elapsed_ms=[round(median(values), 3) if values else None for values in timings],
        score_percent=round(50 * summary['points'] / len(rows), 3),
        pairs_ahead=sum(histogram[3:]),
        pairs_tied=histogram[2],
        pairs_behind=sum(histogram[:2]),
        **summary,
    )


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('log', type=Path)
    parser.add_argument('--book', type=Path, default=BOOK)
    args = parser.parse_args()
    print(json.dumps(report(args.log, args.book), indent=2, allow_nan=False))
