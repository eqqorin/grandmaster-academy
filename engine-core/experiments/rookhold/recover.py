"""Verify the interruption boundary and reconstruct the complete control log."""
from pathlib import Path
import sys
import json
from run import HERE, BOOK, archive, digest, require, load
from gauntlet import summarize,suite


def check(first,last):
    require(digest(first)=='ab378bd18aee22bf68aed82f6fabdadaf27c6b7e095bf301bca82f26bce8e960')
    h,*head=map(json.loads,first.read_text().splitlines())
    j,*tail,summary=map(json.loads,last.read_text().splitlines())
    require(h['pairs']==20 and h['offset']==12 and h['nodes']==24000 and h['jobs']==2)
    require(h['engine_sha256']==load(HERE/'lock.json')['engines'][1::2])
    require(j==dict(h,pairs=6,offset=26) and h['book_sha256']==digest(BOOK))
    require(len(head)==14 and len(tail)==6 and summary==dict(complete=True,**summarize(tail)))
    rows=head+tail
    for (index,b),r in zip(suite(12,20,BOOK),rows,strict=True):
        require(r['index']==index and r['opening']==' '.join(m.uci() for m in b.move_stack))
        require([g['white'] for g in r['games']]==[index%2,1-index%2])
    data=first.read_bytes()+b''.join(last.read_bytes().splitlines(keepends=True)[1:-1])
    return data+(json.dumps(dict(complete=True,**summarize(rows)),separators=(',',':'))+'\n').encode()


def combine(w):
    d=w/'games'
    file=d/'rookhold-parent.jsonl'
    a=w/'offline/first14.jsonl'
    b=w/'finish.jsonl'
    data=check(file,b)
    require(not a.exists())
    file.rename(a)
    with file.open('xb') as f:
        f.write(data)
    with file.with_suffix('.pgn').open('x') as f:
        f.write(archive(file,BOOK))
    return dict(first=digest(a),last=digest(b),joined=digest(file),completed_before=14,
                remaining=6,first_remaining_offset=26)


if __name__=='__main__':
    print(json.dumps(combine(Path(sys.argv[1])),indent=2))
