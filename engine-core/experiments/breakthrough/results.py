"""Validate matched openings, independent scores, budgets and held-out game outcomes."""
from pathlib import Path
from collections import Counter
import statistics,json,sys,chess
here=Path(__file__).resolve().parent
def read(fn):return json.loads((here/fn).read_text())
def stream(fn):return list(map(json.loads,(here/fn).read_text().splitlines()))
ids=read('builds.json')
ids['shelter']=read('shelter-defense.json')['sha']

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
    for name in ['stride','finish','shelter']:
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

from timeline import games, summarize

def check_screen(extra):
    rows=stream(('reserve' if extra else 'initial')+'-timeline.jsonl')
    assert len(rows)==(24 if extra else 52)
    for (name,ix,opening,g),row in zip(games(extra),rows,strict=True):
        assert (name,ix,g['white'],g['score'])==(row['tag'],row['index'],int(not row['white']),row['score'])
        b=chess.Board()
        for token in opening:b.push_uci(token)
        times=iter(row['screen'])
        major=[]
        for j,token in enumerate(g['moves'].split()):
            if b.turn==row['white']:
                if not b.castling_rights and len(b.piece_map())==3 and (b.rooks|b.queens):
                    major.append([b.fullmove_number,b.fen(),'attack' if b.occupied_co[b.turn] & (b.rooks|b.queens) else 'defend'])
                if b.fullmove_number in (9,13,17,21,25,29,33):
                    t=next(times)
                    assert [t['nodes'],t['depth']]==g['search'][j]
                    assert t['turn']==b.fullmove_number and t['fen']==b.fen() and t['played']==b.san(b.parse_uci(token))
                    r=t['reference']
                    assert r['nodes']>0 and r['depth']>0 and r['san']==b.san(b.parse_uci(r['move']))
            b.push_uci(token)
        assert not list(times) and b.ply()==row['plies'] and major==row['major']
    return rows

if __name__=='__main__':
    work=Path(sys.argv[1])
    out=dict(puzzles=tactics())
    assert not out['puzzles']['finish']['lost'] and not out['puzzles']['finish']['gained']
    for n in ['stride','finish']:
        out[n]={'control':group([n+'-parent'],work),
                '200ms':group([n+'-fast',n+'-swift'],work),
                '500ms':group([n+'-long',n+'-deep'],work),
                'standard':read(n+'-standard.json')}
    out['reserve']=group(['finish-reserve-'+str(i) for i in range(6)],work)
    out['rematch']=group(['rematch'],work)
    first,extra=check_screen(False),check_screen(True)
    for name,rows in [('first',first),('extra',extra),('total',first+extra)]:
        d=summarize(rows)
        vals=Counter(r['score'] for r in rows)
        d.update(wins=vals[1],draws=vals[.5],losses=vals[0])
        out[name]=d
    print(json.dumps(out,indent=2))
