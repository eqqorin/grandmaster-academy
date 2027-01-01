"""Recheck both prospective backups with the same limits as the failed requests."""
from pathlib import Path
import sys,json
from branches_cf import HERE, configure, load, digest, require, search, check
from timeout import positions, LIMIT
from forecast import audit
import chess.engine


def pairs():
    old=load(HERE/'expired.json')
    info=audit(load(HERE/'prior.json'))
    require(info==load(HERE/'forecast.json'))
    for (b,item),candidate,prior in zip(positions(),info['stalls'],old['rows'],strict=True):
        require((candidate['round'],candidate['ply'])==(item['round'],item['ply']))
        if candidate['usable']:
            require(candidate['replay'][:2]==[m.uci() for m in b.move_stack[-2:]])
            move=b.san(b.parse_uci(candidate['replay'][2]))
            played=next(m for m in prior['lines'] if m['choice']==item['played'])
            yield b,move,played,next((m for m in prior['lines'] if m['choice']==move),None)


def run(exe):
    require(digest(exe)==load(HERE/'verified.json')['sha256'])
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=120) as sf:
        require(configure(sf,True)==load(HERE/'verified.json')['reference'])
        for b,move,played,old in pairs():
            line=old or search(sf,b,LIMIT,move)
            check(b,line,LIMIT)
            require(move==line['choice'])
            rows.append(dict(fen=b.fen(),played=played,candidate=line,
                             difference=line['score']-played['score']))
    return dict(reference=digest(exe),forecast=digest(HERE/'forecast.json'),rows=rows)


if __name__=='__main__':
    print(json.dumps(run(Path(sys.argv[1])),indent=2))
