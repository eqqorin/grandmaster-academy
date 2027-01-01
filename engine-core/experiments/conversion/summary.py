"""Combine independently replayed scores for one tested binary."""
from argparse import ArgumentParser
import json
from pathlib import Path

from decisions import digest


def build(directory, openings, exercises, fixed, comparison):
    def data(name):
        return json.loads((directory / name).read_text())

    def identities(name):
        with (directory / name).open() as stream:
            return json.loads(stream.readline())

    hashes = data('decisions.json')['sha256']
    header = identities('matched.jsonl')
    if hashes != header['sha256'] or hashes[:2] != data('bench.json')['sha256']:
        raise ValueError('Measurements use different engines')
    for name in ['nodes-10000.json', 'nodes-20000.json']:
        if data(name)['sha256'] != hashes[:2]:
            raise ValueError('Wrong puzzle binaries')
    for name, opponent in [('prior', 0), ('reference', 2), ('endgames', 2)]:
        if identities(name + '.jsonl')['engine_sha256'] != [hashes[1], hashes[opponent]]:
            raise ValueError('Wrong timed match')
    if fixed['matched']['games'] != 80 or fixed['decisions']['games'] != 6:
        raise ValueError('Incomplete replay')
    keys = ['prior', 'reference', 'endgames', 'decisions', 'matched']
    return dict(prior=hashes[0], candidate=hashes[1], stockfish=hashes[2], openings=openings,
                exercises=exercises, node_comparison=comparison, node_replays=fixed,
                pgn_sha256={name: digest(directory / (name + '.pgn')) for name in keys})


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    parser.add_argument('reports', nargs=4, type=Path, help='Opening, exercise and node replay reports, then matched audit')
    args = parser.parse_args()
    summary = build(args.directory, *(json.loads(path.read_text()) for path in args.reports))
    print(json.dumps(summary, indent=2))
