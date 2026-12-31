"""Replay a paired trial and report the observed score, timings and identities."""
import argparse
import json
from pathlib import Path
from statistics import median

from archive_match import archive
from gauntlet import BOOK


def validate_search(game, length):
    trace = game.get('search')
    if not isinstance(trace, list) or len(trace) != length:
        raise ValueError('Missing search data for one or more moves')
    nodes, depth = [0, 0], [0, 0]
    for ply, pair in enumerate(trace):
        if (not isinstance(pair, list) or len(pair) != 2 or
                any(v is not None and (type(v) is not int or v < 0) for v in pair)):
            raise ValueError('Invalid per-move search data')
        side = game['white'] ^ (ply % 2)
        nodes[side] += pair[0] or 0
        depth[side] += pair[1] or 0
    if nodes != game['nodes'] or depth != game['depth']:
        raise ValueError('Per-move search totals disagree with game')


def report(path, book=BOOK):
    # Refuse incomplete games, illegal moves, incorrect colors or false scores.
    archive(path, book)
    with path.open() as stream:
        header, *rows, summary = [json.loads(line) for line in stream]
    timings = [[], []]
    counters = {}
    if header.get('per_move_search'):
        counters = dict(zero_depth=[0, 0], missing_depth=[0, 0], missing_nodes=[0, 0])
    for pair in rows:
        for game in pair['games']:
            length = len(game['moves'].split())
            if counters or 'search' in game:
                validate_search(game, length)
            if counters:
                for ply, (nodes, depth) in enumerate(game['search']):
                    side = game['white'] ^ (ply % 2)
                    counters['zero_depth'][side] += depth == 0
                    counters['missing_depth'][side] += depth is None
                    counters['missing_nodes'][side] += nodes is None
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
        **counters,
        **summary,
    )


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('log', type=Path)
    parser.add_argument('--book', type=Path, default=BOOK)
    args = parser.parse_args()
    print(json.dumps(report(args.log, args.book), indent=2, allow_nan=False))
