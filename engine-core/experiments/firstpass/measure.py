"""Alternate the order of parent and trial on one pinned CPU. Record all latencies in ns."""
from contextlib import ExitStack
import json
from math import ceil
import os
from pathlib import Path
from statistics import median
import subprocess
import sys

import chess.engine
from expired import HERE, OLD, cases, require, digest, request
from probe import Engine, check, fingerprint

ROUNDS = 8
LIMIT = 12000


def read(name):
    return json.loads((HERE/name).read_text())


def record(paths, boards):
    require(os.sched_getaffinity(0) == {6})
    require(digest(paths[0]) == read(OLD/'screen.json')['engines'][1])
    out = dict(hashes=list(map(digest, paths)), histories=fingerprint(boards), cpu=6,
               nodes=LIMIT, rounds=[], lines=[])
    with ExitStack() as stack:
        engines = [stack.enter_context(Engine(path)) for path in paths]
        for i in range(ROUNDS):
            times = [[], []]
            for k in (i % 2, 1 - i % 2):
                e = engines[k]
                e.reset()
                for j,b in enumerate(boards):
                    line, t = e.go(b, f'nodes {LIMIT}')
                    if not i and not k:
                        out['lines'].append(line)
                    require(line == out['lines'][j])
                    times[k].append(t)
            out['rounds'].append(times)
    return out


def stats(samples):
    def summary(xs):
        return [median(xs), sorted(xs)[ceil(.95*len(xs))-1], max(xs)]
    return dict(n=len(samples), table=summary([t[3] for t in samples]),
                ready=summary([sum(t[1:5]) for t in samples]), end=summary([t[-1] for t in samples]))


def audit(out, boards):
    require(out['hashes'][0] == read(OLD/'screen.json')['engines'][1])
    require(out['histories']==fingerprint(boards) and out['nodes']==LIMIT and out['cpu']==6)
    require(len(boards)==15 and len(out['rounds'])==ROUNDS and len(out['hashes'])==2)
    for b, line in zip(boards, out['lines'], strict=True):
        check(b,line)
        require(line[0]>0 and line[1]>0)
    first, later = [[],[]], [[],[]]
    for pair in out['rounds']:
        require(len(pair)==2)
        for k, times in enumerate(pair):
            require(len(times)==len(boards))
            for j, t in enumerate(times):
                require(len(t)==6 and min(t)>=0 and t[0]<=t[1] and sum(t[1:5])<=t[-1]+3)
                (first if j==0 else later)[k].append(t)
    return dict(first=list(map(stats,first)), subsequent=list(map(stats,later)),
                all=[stats(a+b) for a,b in zip(first,later,strict=True)],
                keep=median(t[3] for t in later[1]) < median(t[3] for t in later[0]))


def smoke(path, boards, policy):
    data=''.join(request(b)+'\n' for b in boards)
    moves=subprocess.check_output([path.with_name('budget')],text=True,input=data).splitlines()
    for b, r, line in zip(boards,read('expired.json')['rows'],moves,strict=True):
        require(b.san(b.parse_uci(line.split()[1]))==r[policy])
    with chess.engine.SimpleEngine.popen_uci([str(path.resolve()),'--stages']) as engine:
        for n in (1,512,LIMIT,1,LIMIT):
            result=engine.play(boards[0],chess.engine.Limit(nodes=n),game=object(),
                               info=chess.engine.INFO_BASIC)
            info=result.info
            fields=info['string'].split()
            require(fields[0]=='stages' and len(fields)==9)
            sent,entry,b,t,r,first,ms,end=map(int,fields[1:])
            require(0<=sent<=entry<=end and b+t+r<=end-entry+3)
            require((first==0)==(info['depth']==0)==(n==1))
            require(not first or b+t+r<=first+3<=end-entry+6)
            require(result.move in boards[0].legal_moves)
            print(n,info['depth'],fields[1:],file=sys.stderr)


if __name__=='__main__':
    positions=[b for b,_ in cases()]
    if sys.argv[1]=='--audit':
        print(json.dumps(audit(read('times.json'),positions),indent=2))
    elif sys.argv[1]=='--smoke':
        smoke(Path(sys.argv[2]),positions,sys.argv[3])
    else:
        raw=record(list(map(Path,sys.argv[1:])),positions)
        print(json.dumps(raw,separators=(',',':')))
