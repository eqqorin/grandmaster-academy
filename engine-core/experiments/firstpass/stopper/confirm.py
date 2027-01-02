"""Check every changed choice at 10x the original reference budget and examine child nodes."""
from compare import baseline
from scan import selected,configure,check,require,search,digest,load,DATA,HERE,LIMIT
import chess.engine,json,sys
from pathlib import Path


def probe(ref):
    require(digest(ref)==load(DATA/'verified.json')['sha256'])
    parent=HERE.parent/'trial/target/release/uci'
    exe=HERE/'locked/target/release/uci'
    trial=load(HERE/'compare.json')
    require(digest(parent)==load(DATA/'screen.json')['engines'][1] and digest(exe)==trial['engine'])
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=120) as sf:
        require(configure(sf,True)==load(DATA/'verified.json')['reference'])
        for i,((case,b),record) in enumerate(zip(selected(),trial['records'],strict=True)):
            require(record['index']==i)
            if record['before']==record['after']:
                continue
            moves=[search(sf,b,LIMIT*10,record[k]) for k in ('before','after')]
            for m in moves:
                check(b,m,LIMIT*10)
            rows.append(dict(index=i,details=moves,delta=moves[1]['score']-moves[0]['score']))
    start=next(x for x in load(HERE/'census.json')['rows']
               if x['fen']==load(DATA/'deep.json')[0]['case']['fen'])
    children=[]
    for p in (parent,exe):
        with chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=120) as cf:
            configure(cf)
            for move in ['Na6','Nbd7','h5','Bg4']:
                b=baseline(start)
                b.push_san(move)
                answer=search(cf,b,600000)
                check(b,answer,600000)
                children.append(dict(exe=digest(p),move=move,line=answer))
    return dict(source=digest(HERE/'compare.json'),changed=rows,children=children)


if __name__=='__main__':
    print(json.dumps(probe(Path(sys.argv[1])),indent=2))
