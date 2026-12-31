"""Compare native trials on two fixed node budgets and the uniquely solved rook exercises."""
from pathlib import Path
import json
import sys

import chess.engine

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(Path("engine-core/experiments/shelter").resolve()))
from review import configure, digest, search


def screen(engine):
    quizzes=Path('assets/problems.json')
    groups=json.loads((HERE/'diagrams.json').read_text())
    groups+=json.loads((HERE/'defenders.json').read_text())
    puzzles=[row for shard in groups for row in shard['records']]
    data=json.loads(quizzes.read_text())
    budgets={}
    drills={}
    with chess.engine.SimpleEngine.popen_uci(str(engine.resolve()),timeout=90) as e:
        configure(e)
        for limit in (10000,20000):
            seen=set()
            solved=0
            wrong={}
            for key,fen,line,_,kind in data:
                if kind=='mateIn1' or fen in seen:
                    continue
                seen.add(fen)
                b=chess.Board(fen)
                pick=search(e,b,limit)
                if not 0<pick['used']<=limit:
                    raise ValueError("Budget")
                if b.parse_san(pick['choice'])==b.parse_uci(line[0]):
                    solved+=1
                else:
                    if key in wrong:
                        raise ValueError("Duplicate ID")
                    wrong[key]=pick['choice']
            if len(seen)!=1279 or solved+len(wrong)!=len(seen):
                raise ValueError("Missing test")
            budgets[limit]=dict(solved=solved,missed=wrong)
        for limit in (500,4000):
            correct=0
            misses=[]
            for i,record in enumerate(puzzles):
                b=chess.Board(record['fen'])
                result=search(e,b,limit)
                if result['used']>limit:
                    raise ValueError("Budget")
                if b.parse_san(result['choice']).uci()==record['key']:
                    correct+=1
                else:
                    misses.append([i,result['choice']])
            drills[limit]=dict(correct=correct,misses=misses)
    return dict(engine=digest(engine),puzzles=digest(quizzes),diagrams=digest(HERE/'diagrams.json'),
                extras=digest(HERE/'defenders.json'),benchmark=budgets,drills=drills)


if __name__=='__main__':
    print(json.dumps(screen(Path(sys.argv[1])),indent=2))
