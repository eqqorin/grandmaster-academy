"""Report tactical transitions, move changes, and paired uncertainty. No cherry-picking."""
from pathlib import Path
from collections import Counter
import math,statistics,json,sys,chess
here=Path(__file__).resolve().parent
def read(fn):return json.loads((here/fn).read_text())
def stream(fn):return list(map(json.loads,(here/fn).read_text().splitlines()))
ids=read('builds.json')

def dist(values):
    return dict(n=len(values),mean=statistics.mean(values),median=statistics.median(values),
                better=sum(v>0 for v in values),same=values.count(0),worse=sum(v<0 for v in values))
def decisions():
    header,*rows=stream('fresh.jsonl')
    assert header['hashes']==[ids[k] for k in ['reference','direct','net']] and header['book']==ids['suite']
    assert [r['index'] for r in rows]==list(range(32))
    gaps=[]
    for r in rows:
        options=r['forced']
        best=max(o['score'] for o in options.values())
        gaps.append([best-options[p['move']]['score'] for p in r['picks']])
    fresh={tag:dict(mean_gap=statistics.mean(a),median_gap=statistics.median(a),at_least_80=sum(x>=80 for x in a))
           for tag,a in zip(('direct','net'),zip(*gaps))}
    fresh['net_gain']=dist([a-b for a,b in gaps])
    old=stream('defenses.jsonl')
    assert len(old)==24
    known={}
    for tag in ['net','lite']:
        diff=[r['moves'][tag]['forced']-r['moves']['direct']['forced'] for r in old]
        known[tag]=dist(diff)
        known[tag]['matched_first_choice']=sum(r['moves'][tag]['san']==r['reference'] for r in old)
        known[tag]['changes']=[dict(round=r['round'],side=r['side'],difference=v,before=r['moves']['direct']['san'],after=r['moves'][tag]['san'],reference=r['reference']) for r,v in zip(old,diff) if v or r['round'] in (140,144)]
    return dict(fresh=fresh,previous_errors=known)

def tactics(deep):
    bank=here.parents[2]/'assets/problems.json'
    examples={r[1]:r for r in json.loads(bank.read_text()) if r[4]!='mateIn1'}
    quiet=set()
    for k,fen,solution,*_ in examples.values():
        b=chess.Board(fen)
        move=b.parse_uci(solution[0])
        if not (b.gives_check(move) or b.is_capture(move) or move.promotion):
            quiet.add(k)
    assert len(examples)==1279 and len(quiet)==279
    base=read('direct-deep.json' if deep else '../diagnosis/direct-bank.json')
    hits=set(base['hits'])
    assert base['binary']==ids['direct'] and len(hits)==base['correct']
    out=dict(direct=dict(total=len(hits),quiet=len(hits&quiet)))
    for name in (['net'] if deep else ['net','lite']):
        d=read(name+('-deep.json' if deep else '-bank.json'))
        assert d['binary']==ids[name] and d['bank']==base['bank'] and d['requested_nodes']==base['requested_nodes']
        new=set(d['hits'])
        assert len(new)==d['correct'] and new<={r[0] for r in examples.values()}
        out[name]=dict(total=len(new),quiet=len(new&quiet),gained=sorted(new-hits),lost=sorted(hits-new))
    return out

def paired(tag):
    r=read(tag+'.json')[tag]
    # Signed randomization at the opening-pair level, in half-points.
    histogram=r['pair_histogram']
    scores=[i-2 for i,n in enumerate(histogram) for _ in range(n)]
    n=len(scores)
    assert n==r['opening_pairs'] and r['points']==n+sum(scores)/2
    distrib=Counter({0:1})
    for score in scores:
        nxt=Counter()
        for x,k in distrib.items():
            nxt[x+score]+=k
            nxt[x-score]+=k
        distrib=nxt
    fraction=r['points']/(2*n)
    return dict(pairs=n,points=r['points'],fraction=fraction,
                one_sided_hoeffding_lower=fraction-math.sqrt(math.log(20)/(2*n)),
                two_sided_sign_flip_p=sum(v for x,v in distrib.items() if abs(x)>=abs(sum(scores)))/(2**n))

if __name__=='__main__':
    out=decisions()
    out['tactics']=tactics(False)
    if 'partial' not in sys.argv:
        out['deeper']=tactics(True)
        out['pairs']={tag:paired(tag) for tag in ['net-parent','net-clock','net-replication','lite-parent','lite-clock']}
    print(json.dumps(out,indent=2))
