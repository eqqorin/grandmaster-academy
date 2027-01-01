"""One earliest rook-backed block opportunity per opening. Omit the triggering pair completely."""
from census import DATA,HERE,require,digest,load,candidates
from pathlib import Path
from contextlib import ExitStack
import json,sys,chess.engine
sys.path.insert(0,str(DATA))
from delay import search, configure, check
LIMIT=120000


def selected():
    archive=load(HERE/'census.json')
    require(archive['archive']==digest(DATA/'all-external.json'))
    seen=set()
    for x in sorted(archive['rows'],key=lambda r:(r['ply'],r['source'],r['game'])):
        if not x['backed'] or (x['source']=='firstpass-external.pgn' and x['rd']==14):
            continue
        book=' '.join(x['line'].split()[:16])
        if book in seen:
            continue
        seen.add(book)
        b=chess.Board()
        for m in x['line'].split():
            b.push_uci(m)
        require(b.fen()==x['fen'] and b.ply()==x['ply']-1)
        require((b.parse_san(x['block']),True) in list(candidates(b)))
        yield x,b
    require(len(seen)==34)


def run(exe,ref):
    require([digest(exe),digest(ref)]==load(DATA/'screen.json')['engines'][1:3])
    results=[]
    with ExitStack() as ctx:
        cf,sf=[ctx.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=90)) for p in (exe,ref)]
        configure(cf)
        require(configure(sf,True)==load(DATA/'verified.json')['reference'])
        for i,(x,b) in enumerate(selected(),1):
            a=search(cf,b,LIMIT)
            z=search(sf,b,LIMIT)
            options=sorted({a['choice'],z['choice'],x['block']})
            f=[search(sf,b,LIMIT,s) for s in options]
            require([s['choice'] for s in f]==options)
            for s in (a,z,*f):
                check(b,s,LIMIT)
            scores={s['choice']:s['score'] for s in f}
            results.append(dict(case=x,cf=a,sf=z,forced=f,
                block_delta=scores[x['block']]-scores[a['choice']],
                free_delta=scores[z['choice']]-scores[a['choice']]))
            print(i,file=sys.stderr,flush=True)
    return results


if __name__=='__main__':
    print(json.dumps(run(*map(Path,sys.argv[1:])),indent=2))
