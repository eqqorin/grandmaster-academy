"""Force each new tactical choice at a common budget, retaining earlier measurements."""
from pathlib import Path
import json
import sys
import chess.engine

from screen import S,configure,digest,search


def review(src,reference):
    prior = S.parent/'continuation/choices.json'
    old = json.loads(prior.read_text())
    if old['reference']!=digest(reference):
        raise ValueError('Reference')
    cache = {}
    for r in old['positions'].values():
        for m,e in r['forced'].items():
            if e['requested']==900000:
                cache[r['fen'],m]=e
    pool,added,reused = {},0,0
    for n in (10000,20000):
        scores = json.loads((src/f'test-{n}.json').read_text())
        if scores['checks']!=1279 or scores['puzzles']!=digest(Path('assets/problems.json')):
            raise ValueError('Ordinary sample')
        for row in scores['changes']:
            slot = pool.setdefault(row['id'],dict(fen=row['fen'],answer=row['answer'],tests={}))
            if row['fen']!=slot['fen'] or row['answer']!=slot['answer'] or n in slot['tests']:
                raise ValueError('Key')
            slot['tests'][n]=row['chosen']
    with chess.engine.SimpleEngine.popen_uci(str(reference.resolve()),timeout=90) as e:
        if configure(e,True)!=old['settings']:
            raise ValueError('Settings')
        for key,item in pool.items():
            b = chess.Board(item['fen'])
            forced = {}
            for san in dict.fromkeys(m for pair in item['tests'].values() for m in pair):
                if (b.fen(),san) in cache or (item['fen'],san) in cache:
                    forced[san]=cache.get((b.fen(),san),cache.get((item['fen'],san)))
                    reused+=1
                else:
                    forced[san]=search(e,b,900000,san)
                    added+=1
            item['forced']=forced
            item['swing']={n:forced[c]['score']-forced[a]['score'] for n,(a,c) in item['tests'].items()}
            print(key,item['swing'],file=sys.stderr,flush=True)
    return dict(reference=digest(reference),cache=digest(prior),new=added,reused=reused,positions=pool)


if __name__=='__main__':
    print(json.dumps(review(*map(Path,sys.argv[1:])),indent=2))
