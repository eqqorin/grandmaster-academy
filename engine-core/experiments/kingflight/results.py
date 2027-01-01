"""Validate matched openings, independent scores, budgets and held-out game outcomes."""
from pathlib import Path
from collections import Counter
import statistics,json,sys,chess
here=Path(__file__).resolve().parent
def read(fn):return json.loads((here/fn).read_text())
def stream(fn):return list(map(json.loads,(here/fn).read_text().splitlines()))
ids=read('builds.json')
ids['guard']=read('guard-bank.json')['binary']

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
    base=read('../breakthrough/finish-bank.json')
    hits=set(base['hits'])
    assert base['binary']==ids['direct'] and len(hits)==base['correct']
    out=dict(direct=dict(total=len(hits),quiet=len(hits&quiet)))
    for name in ['king','reply','guard']:
        d=read(name+'-bank.json')
        assert d['binary']==ids[name] and d['bank']==base['bank'] and d['requested_nodes']==base['requested_nodes']
        new=set(d['hits'])
        assert len(new)==d['correct'] and new<={r[0] for r in examples.values()}
        out[name]=dict(total=len(new),quiet=len(new&quiet),gained=sorted(new-hits),lost=sorted(hits-new))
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

from selection import ranking

def missed():
    rows=stream('defenses.jsonl')
    assert len(rows)==24
    result={}
    for name in ['direct','king','reply']:
        delta=[r['moves'][name]['forced']-r['moves']['direct']['forced'] for r in rows]
        result[name]=dict(improved=sum(x>0 for x in delta),worse=sum(x<0 for x in delta),
                          same=delta.count(0),median_cp=statistics.median(delta),mean_cp=statistics.mean(delta),
                          top_choice=sum(r['moves'][name]['san']==r['reference'] for r in rows))
    return result

def totals(rows):
    return {k:sum(g[k] for g in rows) for k in ('wins','draws','losses')}

if __name__=='__main__':
    work=Path(sys.argv[1])
    choice,ranks=ranking()
    out=dict(puzzles=tactics(),selected=choice,selection=ranks,diagnostics=missed())
    assert not out['puzzles']['guard']['lost'] and not out['puzzles']['guard']['gained']
    all_external=[]
    controls=[]
    for name in ('direct','king','reply'):
        def collect(tag,n=4):
            return group([name+'-'+tag+'-'+str(i) for i in range(n)],work)
        out[name]=dict(fast=collect('fast'),long=collect('long'))
        versus=list(out[name].values())
        if name!='direct':
            out[name]['standard']=read(name+'-standard.json')
            out[name]['parent']=group([name+'-parent'],work)
            controls.append(out[name]['parent'])
            versus.append(out[name]['standard'])
        if name==choice:
            out[name]['second']=collect('second',8)
            out[name]['confirmation']=collect('confirm',8)
            controls.append(out[name]['confirmation'])
            versus.append(out[name]['second'])
        out[name]['reference']=totals(versus)
        all_external+=versus
    out['external']=totals(all_external)
    out['controls']=totals(controls)
    assert sum(out['external'].values())==148 and sum(out['controls'].values())==176
    assert read('verified.json')['games']==144
    guard=read('guard-standard.json')
    assert read('guard-builds.json')['guard']==ids['guard']
    out['release_games']=guard
    out['overall_reference']=totals([out['external'],guard])
    assert sum(out['overall_reference'].values())==150
    print(json.dumps(out,indent=2))
