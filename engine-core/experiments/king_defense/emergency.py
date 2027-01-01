"""Grade the moves selected when the first iteration cannot finish."""
from pathlib import Path
import json
import sys

import chess.engine
from short_clock import HERE, cases
from assess import STOCKFISH, configure, digest, grade


if __name__=='__main__':
    binary=Path(sys.argv[1]).resolve()
    if digest(binary)!=STOCKFISH:
        raise ValueError('Unexpected reference')
    archive=json.loads((HERE/'baseline.json').read_text())
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(binary),timeout=120) as e:
        settings=configure(e,True)
        for index,(b,r) in enumerate(zip(cases(),archive['cases'],strict=True)):
            step=r['searches'][0]
            if b.fen()!=r['fen'] or step['budget']!=1 or step['old']['depth'] or step['new']['depth']:
                raise ValueError('Expected no completed iterations')
            row=dict(index=index,default=step['old'],trial=step['new'])
            if step['old']['move']!=step['new']['move']:
                row['reference']=grade(e,b,row,300000)
            rows.append(row)
            print(index,row['default']['san'],row['trial']['san'],row.get('reference',{}).get('delta',0),flush=True)
    data=dict(sha256=archive['sha256']+[digest(binary)],settings=settings,reference_nodes=300000,rows=rows)
    (HERE/'emergency.json').write_text(json.dumps(data,indent=2)+'\n')
