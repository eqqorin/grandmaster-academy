"""Check the two fixed plans, validate measurements and replay every PGN."""
from argparse import ArgumentParser
from collections import Counter
import json
from pathlib import Path
import sys

import chess.pgn

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'scripts'))
from archive_match import archive
from gauntlet import BOOK, digest
from match_report import report
from research_openings import exclude
from verify_reference import verify


def check_match(src, dest, book, tag, hashes, offset, pairs, nodes, ms):
    raw = src / (tag + '.jsonl')
    pgn = src / (tag + '.pgn')
    result = report(raw, book)
    if (result['hashes'] != hashes or not result['complete']
            or result['offset'] != offset or result['opening_pairs'] != pairs
            or result['requested_ms'] != ms or result['nodes_per_move'] != nodes
            or result['jobs'] != (1 if ms else 2) or bool(result['reference']) != bool(ms)
            or archive(raw, book) != pgn.read_text()):
        raise ValueError(f'Incorrect settings, incomplete or altered PGN for {tag}')
    turns, zero, long = [0, 0], [0, 0], [0, 0]
    anomalies = []
    meta, *games, summary = [json.loads(row) for row in raw.read_text().splitlines()]
    if not meta.get('per_move_search') or not summary['complete']:
        raise ValueError('Missing search information')
    for pair in games:
        for game in pair['games']:
            for ply, (work, depth) in enumerate(game['search']):
                side = game['white'] ^ (ply % 2)
                elapsed = game['elapsed_ms'][side][ply // 2]
                if work is None or depth is None or (nodes and work > nodes):
                    raise ValueError('Invalid or missing measurement')
                turns[side] += 1
                zero[side] += work == 0
                if ms and elapsed >= 2 * ms:
                    long[side] += 1
                if (side == 0 and (depth == 0 or work == 0)):
                    anomalies.append(dict(round=pair['index'] + 1, ply=17 + ply, nodes=work,
                                          depth=depth, elapsed_ms=elapsed))
    endings = Counter()
    with pgn.open() as stream:
        while game := chess.pgn.read_game(stream):
            b = game.end().board()
            if game.errors or b.result(claim_draw=True) != game.headers['Result'] or game.headers['Result'] == '*':
                raise ValueError('Invalid result or unfinished game')
            endings[game.headers['Termination']] += 1
    if sum(endings.values()) != pairs * 2:
        raise ValueError('Wrong game count')
    result.update(turns=turns, zero_nodes=zero, candidate_depth_zero=anomalies,
                  terminations=dict(endings), pgn_sha256=digest(pgn), log_sha256=digest(raw))
    if ms:
        result['at_least_twice_requested_time'] = long
    if src.resolve() != dest.resolve():
        for f in [raw, pgn]:
            with (dest/f.name).open('xb') as out:
                out.write(f.read_bytes())
    return result


def audit(data, dest, reference, trial, default):
    book = HERE / 'development.pgn'
    other = exclude([BOOK, HERE.parent/'expansion/development.pgn', HERE.parent/'forks/development.pgn'])
    current = exclude([book])
    if (len(current) != 256 or current & other or
            digest(book) != '406d0161a377084c81138f897be02b7ecbccd325afa7a556c183c742b7595a9f'):
        raise ValueError("Missing or overlapping openings")
    results = {}
    names = ['protected-external', 'protected-default']
    if trial and default:
        candidate, control = digest(trial), digest(default)
    elif not trial and not default:
        stored = json.loads((HERE/'matches.json').read_text())
        candidate, control = stored[names[1]]['hashes']
    else:
        raise ValueError('Pass both trial and default, or neither for original replay')
    if len({candidate, control, digest(reference)}) != 3:
        raise ValueError('Repeated engine')
    results[names[0]] = check_match(data, dest, book, names[0], [candidate, digest(reference)], 46, 6, None, 150)
    results[names[1]] = check_match(data, dest, book, names[1], [candidate, control], 52, 16, 12000, None)
    manifest = dest / 'matches.json'
    with manifest.open('x') as stream:
        print(json.dumps(results, indent=2), file=stream)
    actual = verify(reference, [manifest], [book])
    with (dest/'verified.json').open('x') as stream:
        print(json.dumps(actual, indent=2), file=stream)
    for name, result in results.items():
        print(name, {k:result[k] for k in ('wins','draws','losses','zero_depth','zero_nodes','turns')})


if __name__ == '__main__':
    p = ArgumentParser(description=__doc__)
    p.add_argument('data', type=Path)
    p.add_argument('dest', type=Path)
    p.add_argument('--reference', type=Path, required=True)
    p.add_argument('--trial', type=Path)
    p.add_argument('--default', type=Path)
    audit(**vars(p.parse_args()))
