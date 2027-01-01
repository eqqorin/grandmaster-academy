"""Revisit the two early Black decisions from the last four unseeded games."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys
import chess.engine

HERE = Path(__file__).resolve().parent
CORE = HERE.parents[1]
sys.path.insert(0, str(HERE.parent / 'minor_endings'))
from audit import STOCKFISH, analyze, configure, digest, signature


def targets():
    games = json.loads((HERE.parent/'forcing/normal.json').read_text())['games']
    report = json.loads((HERE.parent/'forcing/losses.json').read_text())
    for entry in report['games']:
        if entry['white']:
            continue
        source = games[entry['game'] - 1]
        check = entry['checks'][0]
        b = chess.Board()
        index = check['ply'] - 1
        moves = source['moves'].split()
        for token in moves[:index]:
            b.push_uci(token)
        if b.fen() != check['fen'] or b.turn or b.san(b.parse_uci(moves[index])) != check['played']:
            raise ValueError('Wrong position')
        yield entry['game'], b, source['search'][index][0], check['played'], check['best']


def result(e,b,n):
    move,score,count,d,pv = signature(e,b,n)
    return dict(move=move.uci(),san=b.san(move),score=str(score.relative),nodes=count,depth=d,
                pv=' '.join(m.uci() for m in pv))


def scan(binary):
    records = []
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve()),timeout=120) as e:
        configure(e)
        for game,b,n,played,target in targets():
            steps = []
            for budget in sorted(set((10000,20000,40000,50000,100000,200000,500000,n))):
                choice = result(e,b,budget)
                print(game,budget,choice['san'],choice['score'],choice['depth'],choice['pv'],flush=True)
                steps.append(dict(budget=budget,**choice))
            records.append(dict(game=game,fen=b.fen(),moves=' '.join(m.uci() for m in b.move_stack),
                                original=n,played=played,target=target,steps=steps))
    return dict(sha256=digest(binary), records=records)


if __name__ == '__main__':
    data = scan(Path(sys.argv[1]))
    (HERE/(sys.argv[2]+'.json')).write_text(json.dumps(data,indent=2)+'\n')
