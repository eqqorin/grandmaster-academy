"""Count wins preserved, wins thrown away and draws lost, including every sampled choice."""
from collections import Counter
from pathlib import Path
import json
import sys
import chess.syzygy

from keys import digest, load, require, HERE, diagram, group, verify

LABELS=('default','combined','order','value','both')


def summarize(folder,tables):
    source=load(HERE/'keys.json')
    rows=[bytes.fromhex(s) for s in source['keys']]
    validated=verify(rows,tables)
    require(all(source[k]==v for k,v in validated.items()))
    comparison=load(folder/'comparison.json')
    chosen=comparison['selected']
    scores={}
    for label in LABELS:
        data=load(folder/f'exact-{label}.json')
        require(data['engine']==comparison['results'][label]['binary'] and
                data['sample']==source['sample_sha256'])
        scores[label]={n:record['moves'].split() for n,record in data['answers'].items()}
    summary={}
    with chess.syzygy.open_tablebase(str(tables)) as tb:
        for index,n in enumerate(('4000','20000')):
            results={label:Counter() for label in LABELS}
            differences={k:[] for k in ('default','combined')}
            for i,row in enumerate(rows):
                b,key,goal=diagram(row)
                outcomes={}
                for label in LABELS:
                    move=b.parse_uci(scores[label][n][i])
                    b.push(move)
                    value=-tb.probe_wdl(b)
                    b.pop()
                    require(value in (-2,0,2) and value<=goal and (value==goal)==(move==key))
                    outcomes[label]=value
                    outcome={2:'win',0:'draw',-2:'loss'}[value]
                    results[label][('winning_' if goal==2 else 'drawing_')+outcome]+=1
                for label in differences:
                    if outcomes[label]!=outcomes[chosen]:
                        differences[label].append([i,outcomes[label],outcomes[chosen]])
            for label,row in results.items():
                require(sum(row.values())==len(rows))
                require(row['winning_win']+row['drawing_draw']==comparison['results'][label]['exact'][index])
            summary[n]=dict(counts=results,differences=differences)
    return dict(selected=chosen,sample=source['sample_sha256'],comparison=summary)


if __name__=='__main__':
    print(json.dumps(summarize(Path(sys.argv[1]),Path(sys.argv[2])),indent=2))
