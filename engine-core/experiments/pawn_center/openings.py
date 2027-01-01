"""Compare held-out openings and all puzzles without changing the candidate."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
from positions import HERE, applies, board
from targets import STOCKFISH, analyze, configure, digest, result
from audit import compare


def grade(engine, b, row, budget):
    values = {}
    for label in ('default','trial'):
        move = b.parse_uci(row[label]['move'])
        score,line = analyze(engine,b,budget,move)
        values[label] = dict(cp=score,line=b.variation_san(line[:10]))
    values['delta'] = values['trial']['cp'] - values['default']['cp']
    return values


def heldout(paths,ref,sample):
    if digest(ref)!=STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    records = []
    rows = json.loads((HERE/sample).read_text())
    with ExitStack() as stack:
        a,c,sf = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=120))
                  for p in [*paths,ref]]
        configure(a)
        configure(c)
        settings = configure(sf,True)
        for index,source in enumerate(rows[:48]):
            b = board(source)
            row = dict(index=index,default=result(a,b,20000),trial=result(c,b,20000))
            if row['default']['move']!=row['trial']['move']:
                row['reference'] = grade(sf,b,row,300000)
                print(index,row['default']['san'],row['trial']['san'],row['reference']['delta'],
                      file=sys.stderr,flush=True)
            records.append(row)
        for row in records:
            if abs(row.get('reference',{}).get('delta',0))>=50:
                row['deeper'] = grade(sf,board(rows[row['index']]),row,1000000)
    return dict(sha256=list(map(digest,[*paths,ref])),settings=settings,nodes=20000,
                reference_nodes=300000,recheck_nodes=1000000,records=records)


if __name__ == '__main__':
    group = sys.argv[1]
    paths = list(map(Path,sys.argv[2:4]))
    if group in ('heldout','extra-review'):
        report = heldout(paths,Path(sys.argv[4]),'positions.json' if group=='heldout' else 'extra.json')
    else:
        report = compare(paths,int(group.removeprefix('final-')),selector=applies,subset='center')
        if report['other']['signatures_changed'] or sum(report[k]['count'] for k in ['center','other'])!=1279:
            raise ValueError('Search changed outside the stated root condition or incomplete sample')
    (HERE/(group+'.json')).write_text(json.dumps(report,indent=2)+'\n')
