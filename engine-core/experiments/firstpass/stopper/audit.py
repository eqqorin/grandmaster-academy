"""Audit the pilot using full game histories and independently replay all search lines."""
from compare import baseline
from scan import DATA,HERE,selected,require,load,check,digest,LIMIT
from census import collect
import json
from statistics import median


def audit():
    census=collect()
    require(census['archive']==digest(DATA/'all-external.json'))
    if (HERE/'census.json').exists():
        require(load(HERE/'census.json')==census)
    scans=load(HERE/'scan.json')
    trial=load(HERE/'compare.json')
    proof=load(HERE/'proof.json')
    require(trial['parent']==digest(HERE/'scan.json') and proof['source']==digest(HERE/'compare.json'))
    require(trial['engine']=='6f7f18071815ee7bd51aece7fc554efd77bd21ac243ee1557464f5f97f48e381')
    reference=load(DATA/'screen.json')['engines'][1]
    deltas=[]
    changed=[]
    for i,((case,b),row,item) in enumerate(zip(selected(),scans,trial['records'],strict=True)):
        require(row['case']==case and item['index']==i)
        for s in (row['cf'],row['sf'],*row['forced'],item['trial'],item['forced']):
            check(b,s,LIMIT)
        old,new=item['before'],item['after']
        require(old==row['cf']['choice'] and new==item['trial']['choice']==item['forced']['choice'])
        forced={s['choice']:s for s in row['forced']}
        require(list(forced)==sorted({old,row['sf']['choice'],case['block']}))
        if new in forced:
            require(forced[new]==item['forced'])
        require(item['change']==item['forced']['score']-forced[old]['score'])
        require(row['block_delta']==forced[case['block']]['score']-forced[old]['score'])
        require(row['free_delta']==forced[row['sf']['choice']]['score']-forced[old]['score'])
        deltas.append(row['block_delta'])
        if old!=new:
            changed.append((i,b,old,new))
    require(len(deltas)==34 and len(changed)==trial['changed'])
    deep=[]
    for (i,b,old,new),p in zip(changed,proof['changed'],strict=True):
        require(p['index']==i and [s['choice'] for s in p['details']]==[old,new])
        for s in p['details']:
            check(b,s,LIMIT*10)
        require(p['delta']==p['details'][1]['score']-p['details'][0]['score'])
        deep.append(p['delta'])
    case=load(DATA/'deep.json')[0]['case']
    b=baseline(next(x for x in census['rows'] if x['fen']==case['fen']))
    for n,r in zip((12000,150000,600000,2400000),trial['diagnostic'],strict=True):
        check(b,r,n)
        require(r['used']<=n)
    keys=[(engine,m) for engine in [reference,trial['engine']] for m in ('Na6','Nbd7','h5','Bg4')]
    for (engine,m),child in zip(keys,proof['children'],strict=True):
        require(engine==child['exe'] and m==child['move'])
        q=b.copy()
        q.push_san(m)
        check(q,child['line'],600000)
    changes=[r['change'] for r in trial['records']]
    require(sum(changes)==trial['total'] and median(changes)==trial['median'])
    return dict(archive=census['archive'],census_rows=len(census['rows']),backed=sum(x['backed'] for x in census['rows']),
                cases=len(deltas),at_most_minus_50=sum(v<=-50 for v in deltas),
                at_least_plus_50=sum(v>=50 for v in deltas),block_median=median(deltas),
                changes=len(changed),first_total=sum(changes),confirmed=deep,
                confirmed_total=sum(deep),trigger=[x['choice'] for x in trial['diagnostic']])


if __name__=='__main__':
    print(json.dumps(audit(),indent=2))
