"""Run with prebuilt native UCI binaries. Keep all outputs in this directory."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys
import chess.engine
from sample import HERE, board, eligible

sys.path.insert(0, str(HERE.parent / 'king_defense'))
import assess
import pairs
import duel
from targets import analyze, configure, digest, result, STOCKFISH


def decisions(engines):
    rows = []
    berlin = 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O'
    for moves, budget in [(berlin, 70272), (berlin + ' a6 Bxc6 dxc6 Nxe5 Nxe4', 50000),
                          ('e4 d5 exd5 c6', 50000), ('e4 d5 exd5', 100000)]:
        b = chess.Board()
        for token in moves.split():
            b.push_san(token)
        if not eligible(b):
            raise ValueError('Inactive trial')
        sweep, grades = [], {}
        for n in sorted({budget, 10000, 20000, 50000, 100000, 200000, 500000}):
            a, c = [result(e, b, n) for e in engines[:2]]
            sweep.append(dict(nodes=n, default=a, trial=c))
        score, pv = analyze(engines[2], b, 1000000)
        target = b.san(pv[0])
        for san in [target] + [step[k]['san'] for step in sweep for k in ('default', 'trial')]:
            if san in grades:
                continue
            value, line = analyze(engines[2], b, 1000000, b.parse_san(san))
            grades[san] = dict(cp=value, line=b.variation_san(line[:12]))
        print(moves, target, [(s['default']['san'], s['trial']['san']) for s in sweep],
              {m: v['cp'] for m, v in grades.items()}, flush=True)
        rows.append(dict(fen=b.fen(), moves=' '.join(m.uci() for m in b.move_stack),
                         budget=budget, target=target, cp=score, sweep=sweep, reference=grades))
    return dict(reference_nodes=1000000, decisions=rows)


def main(mode, paths):
    hashes = list(map(digest, paths))
    if len(set(hashes)) != 3 or hashes[-1] != STOCKFISH:
        raise ValueError('Unexpected binaries')
    if mode == 'pairs':
        return pairs.match(*paths[:2], folder=HERE, build_board=board)
    if mode in ('duel', 'repeat'):
        return duel.run(*paths, repeat=mode == 'repeat', folder=HERE)
    if mode in ('puzzles', 'equivalence'):
        data = assess.compare(paths[:2], 10000, selector=eligible, subset='opening')
        if (data['opening']['count'] + data['other']['count'] != 1279
                or data['other']['signatures_changed']
                or (mode == 'equivalence' and data['opening']['signatures_changed'])):
            raise ValueError('Unexpected search changes')
        print(data)
    elif mode in ('decisions', 'independent'):
        with ExitStack() as stack:
            engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p), timeout=120))
                       for p in paths]
            for e in engines[:2]:
                configure(e)
            settings = configure(engines[2], True)
            report = (decisions(engines) if mode == 'decisions' else
                      assess.independent(engines, folder=HERE, build_board=board))
            data = dict(sha256=hashes, settings=settings, **report)
    else:
        raise ValueError('Unknown mode')
    (HERE / (mode + '.json')).write_text(json.dumps(data, indent=2) + '\n')


if __name__ == '__main__':
    main(sys.argv[1], [Path(p).resolve() for p in sys.argv[2:]])
