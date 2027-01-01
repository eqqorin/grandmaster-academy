"""Find and recheck a missed resource in each of the four normal-start games."""
from contextlib import ExitStack
from start import chess, sys, here, Path, json, configure, digest
sys.path.insert(0,str(here.parent/'initiative'))
from review import analyze

def review(g,sf,us):
    b=chess.Board()
    rows,boards=[],[]
    for i,t in enumerate(g['moves'].split()):
        if b.fullmove_number>20:break
        m=b.parse_uci(t)
        if b.fullmove_number>=5 and b.turn!=g['white']:
            best=analyze(sf,b,40000)
            played=best if best['move']==t else analyze(sf,b,40000,m)
            rows.append(dict(turn=b.fullmove_number,actual=b.san(m),best=best['san'],before=best['score'],
                             played=played['score'],gap=best['score']-played['score']))
            boards.append((b.copy(),m,g['search'][i]))
        b.push(m)
    candidates=[i for i,r in enumerate(rows) if r['before']>=-150] or range(len(rows))
    j=max(candidates,key=lambda i:rows[i]['gap'])
    b,m,(n,d)=boards[j]
    assert n>0 and d>0
    deep=analyze(sf,b,350000)
    attempts=[analyze(us,b,k) for k in (n,4*n)]
    options={b.san(m),rows[j]['best'],deep['san'],*(r['san'] for r in attempts)}
    outcomes={q:analyze(sf,b,350000,b.parse_san(q)) for q in sorted(options)}
    delta=outcomes[deep['san']]['score']-outcomes[b.san(m)]['score']
    return dict(white=not g['white'],screen=rows,selected=rows[j],fen=b.fen(),nodes=n,depth=d,
                production=attempts,free=deep,forced=outcomes,rechecked_gap=delta)

if __name__=='__main__':
    ref,prod=map(Path,sys.argv[1:])
    ids=json.loads((here/'builds.json').read_text())
    proof=json.loads((here/'verified.json').read_text())
    assert digest(ref)==ids['reference'] and digest(prod)==ids['finish']
    with ExitStack() as stack:
        sf,us=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=120)) for p in (ref,prod)]
        assert configure(sf,True)==proof['reference']
        configure(us)
        for name in ('finish','stride'):
            data=(here/(name+'-start.jsonl')).read_text().splitlines()
            assert len(data)==2
            for item in data:
                row=json.loads(item)
                assert row['hashes']==[ids[name],ids['reference']]
                print(json.dumps(dict(trial=name,**review(row['game'],sf,us))),flush=True)
