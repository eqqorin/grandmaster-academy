"""Decompose the eight post-capture positions from the bishop study."""
from pathlib import Path
import json
import subprocess
import sys

from focus import HERE, digest


def run(exe):
    path = HERE/'bishop.json'
    line = json.loads(path.read_text())['line']
    command = subprocess.run([exe],text=True,capture_output=True,check=True,
                             input=''.join(t['fen']+'\n' for t in line))
    fields = ['material','squares','pawns','shield_storm','mobility','activity','ring_danger']
    out = []
    for step,result in zip(line,command.stdout.splitlines(),strict=True):
        phase,base,raw = result.split(' ',2)
        units = dict(zip(fields,json.loads(raw),strict=True))
        if int(sum(units.values())/24)!=int(base):
            raise ValueError('Mismatch')
        king = units['shield_storm']+units['ring_danger']
        out.append(dict(after=step['after'],phase=int(phase),base=int(base),units=units,
                        net_king_cp=round(king/24,2),search=step['white']))
    return dict(source=digest(path),units_per_cp=24,rows=out)


if __name__=='__main__':
    print(json.dumps(run(Path(sys.argv[1]).resolve()),indent=2))
