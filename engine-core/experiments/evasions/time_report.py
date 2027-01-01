"""Preserve every complete benchmark and compare cumulative elapsed times."""
import json
from pathlib import Path
import sys
root = Path(sys.argv[1])
reports = {}
for name, tries in [('initial',['initial']), ('reused',['reused']), ('rays',['ray1','ray2','ray3']), ('pieces',['piece1','piece2','piece3'])]:
    reports[name]={}
    for n in (1000,12000):
        rounds=[json.loads((root/(k+'-'+str(n)+'.json')).read_text()) for k in tries]
        assert all(r['previous']['count']==r['release']['count']==192 and r['budget']==n for r in rounds)
        a,b=[round(sum(r[key]['totalMs'] for r in rounds),2) for key in ['previous','release']]
        reports[name][n]=dict(previousMs=a,candidateMs=b,savedPercent=round(100*(1-b/a),2),runs=rounds)
print(json.dumps(reports,indent=2))
