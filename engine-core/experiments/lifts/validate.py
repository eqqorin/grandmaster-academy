"""Validate the selection and replay archived variation data without engine calls."""
import json
from pathlib import Path
import sys
import chess

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'shelter'))
from verify import check
from scores import score,digest,load
from review_lifts import matches
from certify import verify as verify_proofs


def verify():
    data=load(HERE/'screen.json')
    for filename,sha in data['sources'].items():
        if digest(HERE/filename)!=sha:
            raise ValueError(filename)
    ranking=score(HERE)
    if ranking!=load(HERE/'comparison.json') or data['selected']!=ranking['selected']:
        raise ValueError('Changed ranking')
    known=load(HERE.parent/'shelter/screen.json')
    winner=ranking['scores'][data['selected']]
    if data['engines']!=[known['engines'][0],winner['binary'],known['engines'][2]]:
        raise ValueError('Unexpected binaries')
    for label in ranking['scores']:
        rows=load(HERE/f'{label}.json')['cases']
        b=chess.Board(rows[0]['fen'])
        for loc,played in zip(rows,[None,'Qxg6+','Kf8','Ra3'],strict=True):
            if played:
                b.push_san(played)
            if b.fen()!=loc['fen']:
                raise ValueError('Position')
            for n,row in zip((4000,10000,20000,40000,80000,160000,320000),loc['choices'],strict=True):
                check(b,row,n)
    queen=load(HERE/'sacrifice.json')
    if queen['engine']!=winner['binary'] or not queen['passed']:
        raise ValueError('Queen sacrifice')
    start=chess.Board(load(HERE/(data['selected']+'.json'))['cases'][0]['fen'])
    for n,row in enumerate(queen['attempts']):
        check(start,row,10000 << n)
    if len(queen['attempts'])!=8 or any(row['choice']!=queen['answer'] for row in queen['attempts']):
        raise ValueError('Sacrifice budgets')
    costs=load(HERE/'costs.json')
    if costs['selected']!=data['selected'] or costs['reference']!=data['engines'][2]:
        raise ValueError('Tactical review')
    differences={(key,n) for n,d in zip((10000,20000),winner['changes'],strict=True)
                 for key in d['lost']+d['gained']}
    for case in costs['records']:
        board=chess.Board(case['fen'])
        for side in ('trial','control'):
            check(board,case[side],240000)
        if case['trial']['score']-case['control']['score']!=case['gap']:
            raise ValueError('Benchmark gap')
        for n in case['budgets']:
            differences.remove((case['id'],n))
    if differences:
        raise ValueError('Missing reviews')
    details=load(HERE/'opportunities.json')
    if details['source']!=digest(HERE/'archive.json') or details['reference']!=data['engines'][2]:
        raise ValueError('Reference mismatch')
    favorable=tied=unfavorable=deep=searches=0
    for i,(pair,row) in enumerate(zip(matches(),details['results'],strict=True)):
        original,b=pair
        if (row['index']!=i or row['fen']!=b.fen() or original['move']!=row['played']
            or set(row['searches'])!={*original['options'],row['played']}):
            raise ValueError('History')
        for m,line in row['searches'].items():
            check(b,line,64000)
            searches+=1
            if b.parse_san(line['choice'])!=b.parse_uci(m):
                raise ValueError('Choice')
        best=max(original['options'],key=lambda m:row['searches'][m]['score'])
        top=row['searches'][best]['score']
        gap=top-row['searches'][row['played']]['score']
        if best!=row['best_lift'] or gap!=row['gap']:
            raise ValueError('Score')
        favorable+=int(gap>0)
        tied+=int(gap==0)
        unfavorable+=int(gap<0)
        if gap>=50 and top>=-150:
            deep+=1
            for key in ('played','lift'):
                check(b,row['followup'][key],640000)
        elif row['followup']:
            raise ValueError('Unexpected retry')
    cert=verify_proofs()
    if cert!=load(HERE/'certified.json'):
        raise ValueError('Proof')
    return dict(selected=ranking['selected'],searches=searches,better=favorable,tied=tied,
                worse=unfavorable,deep=deep,previous=16667618,
                added=cert['unique'],exercises=16667618+cert['unique'])


if __name__=='__main__':
    print(json.dumps(verify(),indent=2))
