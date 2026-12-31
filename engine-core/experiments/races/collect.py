"""Check split reports, retain disagreements and summarize the exact outcomes."""
from collections import Counter
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent


def add(wide):
    files = set()
    totals, sample, moves = Counter(), 0, 0
    classes = {'only_win': Counter(), 'only_draw': Counter()}
    identical = None
    for gap in range(4,8):
        record = wide[str(gap)]
        if identical is None:
            identical = record['engines']
        groups = record['groups']
        if (len(groups)!=12 or {(r['kind'],r['layout']) for r in groups} !=
                {(k,l) for k in range(1,4) for l in range(4)} or
                len(set(identical))!=2 or record['engines']!=identical or record['nodes']!=4000):
            raise ValueError('Incomplete reports')
        if sum(s['bytes'] for s in record['shards'])!=record['exercises']*10:
            raise ValueError('Record length')
        files.update(s['sha256'] for s in record['shards'])
        for key, v in record['total'].items():
            if sum(g[key] for g in groups)!=v:
                raise ValueError('Group totals')
            totals[key]+=v
        for key in classes:
            classes[key].update(record[key])
            if sum(record[key].values())!=sum(min(64,g[key]) for g in groups):
                raise ValueError('Samples')
        if record['sample']!=sum(sum(record[key].values()) for key in classes):
            raise ValueError('Sample total')
        sample+=record['sample']
        moves+=record['sample_moves']
    if len(files)!=12:
        raise ValueError('Repeated data')
    before = json.loads((HERE/'audit.json').read_text())['exercises']
    fresh = totals['only_win']+totals['only_draw']
    result = Counter()
    for kind, bucket in classes.items():
        target = 'W' if kind=='only_win' else 'D'
        for outcomes,n in bucket.items():
            result[''.join('Y' if ch==target else 'N' for ch in outcomes)]+=n
    return dict(before=before, fresh=fresh, after=before+fresh, totals=totals, sample=sample,
                sample_moves=moves, details=classes, outcomes=result,
                control=result['YY']+result['YN'], trial=result['YY']+result['NY'])


if __name__=='__main__':
    if len(sys.argv)==2:
        d = Path(sys.argv[1])
        results = {str(k):json.loads((d/str(k)/'sample.json').read_text()) for k in range(4,8)}
        print(json.dumps(dict(summary=add(results), results=results), indent=2))
    else:
        current = json.loads((HERE/'wide.json').read_text())
        summary = add(current['results'])
        if current['summary']!=summary:
            raise ValueError('Changed totals')
        print(json.dumps(summary,indent=2))
