"""Identify scheduling stalls. Retain every scored game in the primary counts."""
from pathlib import Path
import sys,json,statistics
here=Path(__file__).resolve().parent
def audit(tag):
    hdr,*rows,summary=map(json.loads,(here/(tag+'.jsonl')).read_text().splitlines())
    assert summary['complete']
    elapsed=[[],[]]
    flagged=[]
    clean=[]
    for r in rows:
        flags=[]
        for g in r['games']:
            for j in [0,1]:elapsed[j].extend(g['elapsed_ms'][j])
            for ply,(n,d) in enumerate(g['search']):
                j=ply%2^g['white']
                if n==0 or d==0:
                    flags.append(dict(round=r['index']+1,white_index=g['white'],engine_index=j,
                                 ply=17+ply,nodes=n,depth=d,ms=g['elapsed_ms'][j][ply//2]))
        if flags:flagged.extend(flags)
        else: clean.extend(g['score'] for g in r['games'])
    return dict(games=len(rows)*2,score=summary['points'],zero_search=flagged,
                sensitivity_only=dict(complete_pairs_without_zero_search=len(clean)//2,points=sum(clean)),
                requested_ms=hdr['ms'],ms_summary=[dict(median=statistics.median(times),
                p95=statistics.quantiles(times,n=20,method='inclusive')[-1],maximum=max(times),
                over_two_budgets=sum(t>=2*hdr['ms'] for t in times)) for times in elapsed])
if __name__=='__main__':
    print(json.dumps({name+'-'+kind:audit(name+'-'+kind) for name in ['net','lite']
                      for kind in ['clock','external','longer']},indent=2))
