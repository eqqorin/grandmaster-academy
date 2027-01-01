"""Recover original reversible histories and compare both selectors on each expired turn."""
import json
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
OLD = HERE.parent/'rookrace/lanes'
sys.path.insert(0, str(OLD))
from small import cases, require, digest
from fallback import request


def measure(binary):
    items = list(cases())
    data = ''.join(request(b)+'\n' for b, event in items)
    replies = subprocess.check_output([binary], text=True, input=data).splitlines()
    rows = []
    expected = json.loads((OLD/'budgets.json').read_text())['decisions']
    for (b, event), line, earlier in zip(items, replies, expected, strict=True):
        parent, trial = [b.san(b.parse_uci(u)) for u in line.split()]
        require(earlier['choices'][0] == parent and earlier['depths'][0] == 0)
        rows.append(dict(game=event['log'], rd=event['round'], ply=event['ply'],
                         fen=b.fen(), played=event['played'], parent=parent, trial=trial))
    require(len(rows) == 15)
    return dict(driver=digest(binary), prior=digest(OLD/'all-external.json'), rows=rows)


if __name__ == '__main__':
    print(json.dumps(measure(Path(sys.argv[1])), indent=2))
