"""Recheck all avoidable two-move mating threats with full game history."""
from pathlib import Path
import sys, json
import chess.pgn
import chess.engine
from common import HERE, load, require, digest
from delay import configure, check

PGN = HERE/'pressure-external.pgn'
CASES = HERE/'tactics.json'
NODES = 2400000


def cases():
    report = load(CASES)
    require(digest(PGN) == report['source'] == load(HERE/'verified.json')['matches'][0]['pgn_sha256'])
    with PGN.open() as f:
        for row in report['records']:
            game = chess.pgn.read_game(f)
            require(game and not game.errors and int(game.headers['Round']) == row['round'])
            name = 'White' if row['side'] == 'w' else 'Black'
            require(game.headers[name].startswith('gma-engine-'))
            moves = list(game.mainline_moves())
            for t in row['turns']:
                if not (t['threat'] and t['safe']):
                    continue
                b = game.board()
                for m in moves[:t['ply']-1]:
                    b.push(m)
                require(b.turn == (row['side'] == 'w'))
                played = moves[b.ply()]
                require(played.uci() == t['played'] and played.uci() not in t['safe'])
                options = [b.san(b.parse_uci(m)) for m in t['safe']]
                yield b, dict(round=row['round'], ply=t['ply'], fen=b.fen(),
                              played=b.san(played), avoid=options)
        require(chess.pgn.read_game(f) is None)


def run(ref):
    pin = load(HERE/'verified.json')
    require(digest(ref) == pin['sha256'])
    rows = []
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()), timeout=200) as sf:
        require(configure(sf, True) == pin['reference'])
        for b, info in cases():
            lines = []
            for move in (None, info['played']):
                options = dict(root_moves=[b.parse_san(move)]) if move else {}
                result = sf.analyse(b, chess.engine.Limit(nodes=NODES), game=object(), **options)
                score = result['score'].relative
                lines.append(dict(requested=NODES, used=result['nodes'], depth=result['depth'],
                                  choice=b.san(result['pv'][0]), pv=b.variation_san(result['pv'][:16]),
                                  cp=score.score(), mate=score.mate()))
            rows.append(dict(position=info, lines=lines))
    return dict(reference=pin['sha256'], tactics=digest(CASES), rows=rows)


def audit(v):
    require(v['reference'] == load(HERE/'verified.json')['sha256'] and v['tactics'] == digest(CASES))
    for (b, info), r in zip(cases(), v['rows'], strict=True):
        require(r['position'] == info and len(r['lines']) == 2)
        for line in r['lines']:
            check(b, line, NODES)
            require((line['cp'] is None) != (line['mate'] is None))
        free, forced = r['lines']
        require(forced['choice'] == info['played'] and forced['mate'] in (-1, -2))
        require(free['choice'] in info['avoid'])


if __name__ == '__main__':
    data = load(HERE/'defend.json') if sys.argv[1] == '--audit' else run(Path(sys.argv[1]))
    audit(data)
    print(json.dumps(data, indent=2))
