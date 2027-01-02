"""Check the largest apparent chance and each flagged early error with full move history."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.pgn
import chess.engine

from fixed import ROOT, configure, digest
sys.path.insert(0, str(ROOT.parent / 'threats'))
from deepen import search


def study(directory, prefix, reference, paths):
    def load(name):
        return json.loads((directory / f'{prefix}-{name}.json').read_text())

    chances, slips = load('opportunities'), load('slips')
    entry, = chances['matches']
    pgn = (ROOT.parent / 'passers' if prefix == 'passers' else directory) / entry['source']
    hashes = [digest(p) for p in paths]
    if (hashes != json.loads((directory/'fixed.json').read_text())['engines']
            or slips['sha256'] != chances['teacher'] or digest(reference) != chances['teacher']
            or slips['sources'] != {pgn.name: digest(pgn)} or digest(pgn) != entry['pgn_sha256']):
        raise ValueError('Changed inputs')
    peak, peak_round = max(((r, g['round']) for g in entry['games'] for r in g['reviews']),
                            key=lambda pair: pair[0]['review_cp'])
    checks = {(peak_round, peak['ply']): dict(fen=peak['fen'], played=peak['played'],
                                              suggested=peak['best'], source='peak')}
    for r in slips['decisions']:
        key = r['round'], r['ply']
        checks.setdefault(key, dict(fen=r['fen'], played=r['move'], suggested=r['suggestion'],
                                    source='early'))
        if checks[key]['source'] == 'peak':
            checks[key]['source'] += ' and early'
    rows = []
    with ExitStack() as stack:
        players = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=90))
                   for p in [*paths, reference]]
        for p in players[:2]:
            configure(p)
        if configure(players[2], True) != chances['reference']:
            raise ValueError('Changed settings')
        source = stack.enter_context(pgn.open())
        while game := chess.pgn.read_game(source):
            b = game.board()
            side = game.headers['White'].startswith('gma-engine-')
            for ply, m in enumerate(game.mainline_moves(), 1):
                key = game.headers['Round'], ply
                if key in checks and b.turn == side:
                    row = checks.pop(key)
                    if row['fen'] != b.fen() or row['played'] != b.san(m) or game.errors:
                        raise ValueError('Wrong game or move')
                    trial = [search(p, b, 120000) for p in players[:2]]
                    best = search(players[2], b, 440000)
                    choices = dict.fromkeys([row['played'], row['suggested'], best['choice'],
                                             *(r['choice'] for r in trial)])
                    forced = {m: search(players[2], b, 440000, m) for m in choices}
                    gap = forced[row['suggested']]['score'] - forced[row['played']]['score']
                    rows.append(dict(**row, round=key[0], ply=ply, full=best, engines=trial,
                                     forced=forced, suggested_gain=gap))
                b.push(m)
    if checks:
        raise ValueError('Missed decision')
    return dict(match=entry['source'], pgn=digest(pgn), reference=chances['teacher'], builds=hashes,
                peak_review_cp=peak['review_cp'], early_flags=len(slips['decisions']), cases=rows)


if __name__ == '__main__':
    d = Path(sys.argv[1])
    prefix = sys.argv[2]
    if prefix not in ('passers', 'horizon'):
        raise ValueError('Wrong source')
    print(json.dumps(study(d, prefix, Path(sys.argv[3]), [d/'clean-uci', d/'trial-uci']), indent=2))
