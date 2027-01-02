"""Recover the interrupted prefix and both continuation files from the archived records."""
from hashlib import sha256
import json
from run import HERE,SCHEDULE,SCRIPTS,digest,require,load
from resume import reader


def encode(row):
    return (json.dumps(row,separators=(',',':'))+'\n').encode()


def prove():
    summary=reader(SCRIPTS/'gauntlet.py').summarize
    records=load(HERE/'recovery.json')
    matches=load(HERE/'matches.json')
    require(set(records)==set(matches)=={i[0] for i in SCHEDULE})
    for tag,start,count,slot in SCHEDULE:
        p=HERE/(tag+'.jsonl')
        entry=records[tag]
        require(digest(p)==entry['joined']==matches[tag]['log_sha256'])
        raw=p.read_bytes().splitlines(keepends=True)
        head,*rows,tail=map(json.loads,raw)
        require(tail==entry['summary']=={'complete':True,**summary(rows)})
        require(len(rows)==count and [r['index'] for r in rows]==list(range(start,start+count)))
        n=entry['saved']
        require(n==(3 if slot==2 else 0))
        require(head['offset']==start and head['pairs']==count)
        if n:
            require(sha256(b''.join(raw[:n+1])).hexdigest()==entry['prefix'])
        else:
            require(entry['prefix'] is None)
        require(entry['first_unrecorded']==start+n and entry['remaining']==count-n)
        h={**head,'offset':start+n,'pairs':count-n}
        suffix=encode(h)+b''.join(raw[n+1:-1])+encode({'complete':True,**summary(rows[n:])})
        require(sha256(suffix).hexdigest()==entry['suffix'])
        print(tag,n,'saved pairs and',count-n,'remaining pairs verified')


if __name__=='__main__':
    prove()
