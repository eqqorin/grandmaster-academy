"""Report tactical transitions, move changes, and paired uncertainty. No cherry-picking."""
from pathlib import Path
from collections import Counter
import statistics,json,sys,chess
here=Path(__file__).resolve().parent
def read(fn):return json.loads((here/fn).read_text())
def stream(fn):return list(map(json.loads,(here/fn).read_text().splitlines()))
ids=read('builds.json')

def dist(values):
    return dict(n=len(values),mean=statistics.mean(values),median=statistics.median(values),
                better=sum(v>0 for v in values),same=values.count(0),worse=sum(v<0 for v in values))
def tactics():
    bank=here.parents[2]/'assets/problems.json'
    examples={r[1]:r for r in json.loads(bank.read_text()) if r[4]!='mateIn1'}
    quiet=set()
    for k,fen,solution,*_ in examples.values():
        b=chess.Board(fen)
        move=b.parse_uci(solution[0])
        if not (b.gives_check(move) or b.is_capture(move) or move.promotion):
            quiet.add(k)
    assert len(examples)==1279 and len(quiet)==279
    base=read('../diagnosis/direct-bank.json')
    hits=set(base['hits'])
    assert base['binary']==ids['direct'] and len(hits)==base['correct']
    out=dict(direct=dict(total=len(hits),quiet=len(hits&quiet)))
    for name in ['activity','forcing']:
        d=read(name+'-bank.json')
        assert d['binary']==ids[name] and d['bank']==base['bank'] and d['requested_nodes']==base['requested_nodes']
        new=set(d['hits'])
        assert len(new)==d['correct'] and new<={r[0] for r in examples.values()}
        out[name]=dict(total=len(new),quiet=len(new&quiet),gained=sorted(new-hits),lost=sorted(hits-new))
    return out

def previous():
    data=stream('defenses.jsonl')
    assert len(data)==24
    out={}
    for name in ('direct','activity','forcing'):
        delta=[r['moves'][name]['forced']-r['moves']['direct']['forced'] for r in data]
        out[name]=dict(vs_direct=dist(delta),first_choices=sum(r['moves'][name]['san']==r['reference'] for r in data),
                       cases=[dict(round=r['round'],side=r['side'],target=r['reference'],choice=r['moves'][name]['san'],
                                   difference=x) for r,x in zip(data,delta) if x or (r['round'] in (140,144) and r['side']=='black')])
    return out

def group(tags,work):
    """Use paired randomization for parent comparisons. Retain all time outliers."""
    played=[]
    scores=[]
    replay={}
    for tag in tags:
        r=read(tag+'.json')[tag]
        assert r['complete']
        j=work/(tag+'-replay.json')
        if not j.exists():j=work/'additional'/j.name
        x=json.loads(j.read_text())[tag]
        assert [x[k] for k in ['wins','draws','losses']]==[r[k] for k in ['wins','draws','losses']]
        replay[tag]=x
        _,*pairs,footer=stream(tag+'.jsonl')
        assert footer['complete'] and len(pairs)*2==x['games']
        for p in pairs:
            played+=p['games']
            scores.append(int(2*sum(g['score'] for g in p['games']))-2)
    outcomes=Counter(g['score'] for g in played)
    n=len(played)
    fraction=(outcomes[1]+outcomes[.5]*.5)/n
    settings={k:r[k] for k in ['hashes','nodes_per_move','requested_ms']}
    for tag in tags:
        assert all(read(tag+'.json')[tag][k]==v for k,v in settings.items())
    stats=[]
    for side in (0,1):
        times=[ms for g in played for ms in g['elapsed_ms'][side]]
        tree=[v for g in played for v in g['search'][side^g['white']::2]]
        assert len(tree)==len(times)
        ms=settings['requested_ms']
        stats.append(dict(turns=len(tree),median_ms=statistics.median(times),
                          at_least_twice_budget=sum(t>=ms*2 for t in times) if ms else None,
                          zero_nodes=sum(n==0 for n,_ in tree),zero_depth=sum(d==0 for _,d in tree),
                          median_depth=statistics.median(d for _,d in tree),median_nodes=statistics.median(n for n,_ in tree)))
    result=dict(**settings,games=n,wins=outcomes[1],draws=outcomes[.5],losses=outcomes[0],
                points=fraction*n,terminations=Counter(g['termination'] for g in played),
                clocks=stats,independent_replay=replay)
    if settings['hashes'][1]==ids['direct']:
        distrib=Counter({0:1})
        for score in scores:
            nxt=Counter()
            for x,k in distrib.items():
                nxt[x+score]+=k
                nxt[x-score]+=k
            distrib=nxt
        result.update(two_sided_sign_flip_p=sum(v for x,v in distrib.items() if abs(x)>=abs(sum(scores)))/(2**len(scores)),
                      pairs_ahead=sum(s>0 for s in scores),pairs_even=scores.count(0),pairs_behind=sum(s<0 for s in scores))
    return result

if __name__=='__main__':
    work=Path(sys.argv[1])
    controls={m:group([m+'-parent'],work) for m in ['activity','forcing']}
    controls['timed']=group(['clock-'+str(i) for i in range(4)],work)
    external={'activity150':group(['activity-fast','activity-rapid','blitz-a','blitz-b'],work),
              'activity250':group(['quarter'],work),'activity500':group(['activity-deep','activity-long'],work),
              'activity1000':group(['second-a','second-b'],work),
              'forcing150':group(['forcing-fast','forcing-rapid'],work),
              'forcing500':group(['forcing-long','forcing-deep'],work)}
    rematches={m:group(['retry-'+m],work) for m in ['direct','net','forcing']}
    targeted={m:group(['round-'+m],work) for m in ['activity','direct','net','forcing']}
    assert sum(r['games'] for r in controls.values())==192
    for items,path,n in [(external,'verified.json',128),(rematches,'rematches.json',18),(targeted,'follow.json',8)]:
        ref=read(path)
        assert ref['games']==n and ref['sha256']==ids['reference']
        assert all(sum(r[k] for r in items.values())==ref[k] for k in ['games','wins','draws','losses'])
    print(json.dumps(dict(controls=controls,paired=external,initial=read('standard.json'),rematches=rematches,round160=targeted,
                          tactics=tactics(),previous=previous()),indent=2))
