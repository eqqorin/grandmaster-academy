"""Replay selected losses under larger equal node budgets, with one reference per move."""
import argparse
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess
import chess.engine

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from gauntlet import digest, configure
from defensive_decisions import analyze


def retry(teacher, binaries, cases):
    sha = digest(teacher)
    identities = [digest(p) for p in binaries]
    if len(set([sha, *identities])) != 4:
        raise ValueError('Expected a reference and three different builds')
    limits = [120000, 480000]
    rows = []
    sources = {}
    with ExitStack() as stack:
        def launch(path):
            return stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(path.resolve()), timeout=90))
        ref = launch(teacher)
        settings = configure(ref, True)
        engines = [launch(p) for p in binaries]
        for engine in engines:
            configure(engine)
        for case_file in cases:
            doc = json.loads(case_file.read_text())
            if (doc['reference'] != settings or doc['sha256'] != sha or not doc['decisions']
                    or set(doc['sources']) & set(sources)):
                raise ValueError('Missing cases, duplicate source or different reference')
            sources.update(doc['sources'])
            for case in doc['decisions']:
                pos = chess.Board(case['fen'])
                options = {case['move'], case['suggestion']}
                moves = []
                for engine in engines:
                    line = []
                    for limit in limits:
                        info = engine.analyse(pos, chess.engine.Limit(nodes=limit), game=object())
                        m = info['pv'][0]
                        if info['nodes'] > limit or not pos.is_legal(m):
                            raise ValueError('Search budget or legality failure')
                        line.append(pos.san(m))
                    moves.append(line)
                    options.update(line)
                _, pv = analyze(ref, pos, 240000)
                options.add(pos.san(pv[0]))
                forced = {san: analyze(ref, pos, 240000, pos.parse_san(san))[0] for san in sorted(options)}
                best = max(forced.values())
                shortfall = [[best - forced[name] for name in line] for line in moves]
                rows.append(dict(fen=case['fen'], round=case['round'], game_move=case['move'],
                                 reference=pos.san(pv[0]), forced_cp=forced, plays=moves, shortfall_cp=shortfall))
    if not rows or len({r['fen'] for r in rows}) != len(rows):
        raise ValueError('Missing or repeated case')
    total = []
    for i in range(3):
        columns = list(zip(*(row['shortfall_cp'][i] for row in rows)))
        total.append(dict(total_cp=list(map(sum, columns)),
                          at_least_100cp=[sum(v >= 100 for v in c) for c in columns]))
    return dict(sha256=sha, settings=settings, builds=identities, limits=limits, forced_nodes=240000,
                sources=sources, totals=total, positions=rows)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--teacher', required=True, type=Path)
    p.add_argument('--cases', required=True, type=Path, action='append')
    p.add_argument('build', nargs=3, type=Path)
    args = p.parse_args()
    print(json.dumps(retry(args.teacher, args.build, args.cases), indent=2))
