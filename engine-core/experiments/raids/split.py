"""Compare the moves at the one observed split. Keep full prefix history."""
import json,sys
from pathlib import Path
import chess.engine
from inputs import HERE,digest,load,require
from exposure import divergence,search,configure,check,LIMIT


def position():
    details=divergence()
    require(details['diverged']==1)
    item=details['details'][0]
    log=HERE/'raids-parent.jsonl'
    rows=list(map(json.loads,log.read_text().splitlines()))[1:-1]
    row=next(v for v in rows if v['index']+1==item['rd'])
    b=chess.Board()
    for m in row['opening'].split():
        b.push_uci(m)
    for m in row['games'][0]['moves'].split()[:item['ply']-17]:
        b.push_uci(m)
    require(b.fen()==item['fen'])
    return b,item


def options(item,free):
    return sorted({item['parent'],item['trial'],free['choice'],*item['targets']})


def run(ref):
    b,item=position()
    require(digest(ref)==load(HERE/'verified.json')['sha256'])
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=180) as engine:
        require(configure(engine,True)==load(HERE/'verified.json')['reference'])
        free=search(engine,b,LIMIT)
        forced=[search(engine,b,LIMIT,m) for m in options(item,free)]
    return dict(item=item,binary=digest(ref),free=free,forced=forced)


def audit(report):
    b,item=position()
    require(item==report['item'] and report['binary']==load(HERE/'verified.json')['sha256'])
    check(b,report['free'],LIMIT)
    for m,line in zip(options(item,report['free']),report['forced'],strict=True):
        check(b,line,LIMIT)
        require(m==line['choice'])


if __name__=='__main__':
    evidence=load(HERE/'split.json') if sys.argv[1]=='--audit' else run(Path(sys.argv[1]))
    audit(evidence)
    print(json.dumps(evidence,indent=2))
