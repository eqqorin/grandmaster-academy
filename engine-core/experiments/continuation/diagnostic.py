"""Replay the 15 selected mistakes from full game histories. Keep all outcomes."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
import chess.pgn

ROOT = Path(__file__).resolve().parent
EARLIER = ROOT.parent / 'quiescence'
sys.path.insert(0, str(ROOT.parent / 'threats'))
from deepen import search
from gauntlet import configure, digest


def archived():
    costly = json.loads((EARLIER / 'depth.json').read_text())
    deeper = {row['fen'] for row in costly['cases']}
    for family in ('passers', 'horizon'):
        filename = EARLIER / f'{family}-review.json'
        audit = json.loads(filename.read_text())
        archive = (ROOT.parent / 'passers' if family == 'passers' else EARLIER) / audit['match']
        if digest(archive) != audit['pgn']:
            raise ValueError('Archived game changed')
        selected = {r['fen']: r for r in audit['cases'] if 'early' in r['source']}
        with archive.open() as src:
            while game := chess.pgn.read_game(src):
                if game.errors:
                    raise ValueError('Invalid source')
                b = game.board()
                for ply, move in enumerate(game.mainline_moves(), 1):
                    row = selected.get(b.fen())
                    if row and row['round'] == game.headers['Round'] and row['ply'] == ply:
                        if row['played'] != b.san(move):
                            raise ValueError('Wrong source move')
                        del selected[b.fen()]
                        yield row, b.copy(), b.fen() in deeper
                    b.push(move)
        if selected:
            raise ValueError('Unmatched position')


def run(directory, reference):
    paths = [directory/'clean-uci', directory/'trial-uci', reference]
    hashes = [digest(p) for p in paths]
    if len(set(hashes)) != 3:
        raise ValueError('Repeated engine')
    cases = []
    with ExitStack() as stack:
        players = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=90))
                   for p in paths]
        for player in players[:2]:
            configure(player)
        settings = configure(players[2], True)
        if settings != json.loads((EARLIER/'verified.json').read_text())['reference']:
            raise ValueError('Unexpected reference options')
        for row, b, deep in archived():
            budgets = [120000, 1920000] if deep else [120000]
            pairs = [[search(p, b, n) for p in players[:2]] for n in budgets]
            for n, pair in zip(budgets, pairs, strict=True):
                for record in pair:
                    if not 0 < record['used'] <= n or not b.is_legal(b.parse_san(record['choice'])):
                        raise ValueError('Incorrect search budget or move')
            choices = dict.fromkeys([row['played'], row['suggested'], *(p['choice'] for pair in pairs for p in pair)])
            forced = {m: search(players[2], b, 440000, m) for m in choices}
            delta = [forced[t['choice']]['score'] - forced[a['choice']]['score'] for a,t in pairs]
            cases.append(dict(round=row['round'], ply=row['ply'], fen=b.fen(), played=row['played'],
                              suggestion=row['suggested'], comparisons=pairs, forced=forced, delta=delta))
            print(row['round'], row['ply'], delta, file=sys.stderr, flush=True)
    if len({c['fen'] for c in cases}) != 15 or len(cases) != 15 or sum(len(r['delta']) for r in cases) != 18:
        raise ValueError('Incomplete selection')
    return dict(engines=hashes, reference=settings, cases=cases)


if __name__ == '__main__':
    print(json.dumps(run(Path(sys.argv[1]), Path(sys.argv[2])), indent=2))
