"""Combine four outputs of the earlier 10,000-node check."""
from pathlib import Path
import json,sys
from verify import hashes,require
bank={k:json.loads(Path(p).read_text()) for k,p in zip(['previous','trade','direct','guard'],sys.argv[1:],strict=True)}
for k,entry in bank.items():
    require(entry['binary']==hashes[k] and len(set(entry['hits']))==entry['solved'])
prior=bank.pop('previous')
out={}
for k,a in bank.items():
    out[k]=dict(total=1279,was=prior['solved'],now=a['solved'],
                gained=sorted(set(a['hits'])-set(prior['hits'])),lost=sorted(set(prior['hits'])-set(a['hits'])),
                diagnostics_unchanged=a['cases']==prior['cases'])
print(json.dumps(out,indent=2))
