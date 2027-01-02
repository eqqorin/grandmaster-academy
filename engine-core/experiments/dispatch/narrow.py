"""Evaluate the narrower root-relative condition with the same diagnostics."""
import sys
from pathlib import Path
import json
from guard import audit, collect, load, HERE

if __name__=='__main__':
    bench=HERE/'defending-bench.json'
    if sys.argv[1]=='--audit':
        result=audit(load(HERE/'defending.json'),bench)
    else:
        result=collect(*map(Path,sys.argv[1:]),bench)
        audit(result,bench)
    print(json.dumps(result,indent=2))
