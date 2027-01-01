"""Recheck the recorded zero-search positions, then compare steady-state startup."""
from collections import Counter
from contextlib import ExitStack
from hashlib import sha256
from itertools import permutations
import json
from math import ceil
import os
from pathlib import Path
from statistics import median
import subprocess as sp
import sys

import chess
from prepare import HERE, NAMES, digest, require

OLD = HERE.parent/'escapes'
sys.path.insert(0, str(OLD))
from fallback import inputs
from keys import load

ORDER = list(permutations(NAMES))
MODES = (('nodes 12000',12), ('movetime 150',4))


def binaries(work):
    return {name:work/name/'target/release/uci' for name in NAMES}


def encode(b):
    if b.move_stack:
        return 'position startpos moves ' + ' '.join(m.uci() for m in b.move_stack)
    return 'position fen ' + b.fen()


def positions():
    events, ordinary, _ = inputs()
    rows = [b for b, _ in events+ordinary]
    require(len(rows)==1285)
    return rows


def fingerprint(rows):
    return sha256(''.join(encode(b)+'\n' for b in rows).encode()).hexdigest()


class Engine:
    def __init__(self, path):
        self.p = sp.Popen([path,'--timings'], text=True, stdin=sp.PIPE, stdout=sp.PIPE,
                          bufsize=1)
        self.send('uci')
        while self.read() != 'uciok':
            pass
        self.reset()

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.send('quit')
        require(self.p.wait(timeout=30)==0)

    def send(self, text):
        print(text,file=self.p.stdin,flush=True)

    def read(self):
        line=self.p.stdout.readline()
        require(bool(line))
        return line.strip()

    def reset(self):
        self.send('ucinewgame\nisready')
        require(self.read()=='readyok')

    def go(self,b,limit):
        self.send(encode(b)+'\ngo '+limit)
        timing=self.read().split()
        require(timing[:3]==['info','string','startup'] and len(timing)==9)
        info=self.read().split()
        require(info[:2]==['info','depth'] and info[3]=='score' and info[6]=='nodes')
        pv=info[info.index('pv')+1:]
        require(pv and self.read()=='bestmove '+pv[0])
        return [int(info[7]),int(info[2]),info[4],int(info[5]),' '.join(pv)], list(map(int,timing[3:]))


def check(b,line):
    n,d,kind,score,pv=line
    require(n>=0 and d>=0 and kind in ('cp','mate') and isinstance(score,int))
    k=b.copy()
    for u in pv.split():
        k.push_uci(u)
    require(len(k.move_stack)>len(b.move_stack))


def fixed(work,rows):
    reports={}
    for name,path in binaries(work).items():
        with Engine(path) as e:
            sample=[e.go(b,'nodes 10000')[0] for b in rows]
        reports[name]=dict(engine=digest(path),decisions=sample)
        print('completed',name,file=sys.stderr,flush=True)
    return dict(inputs=fingerprint(rows),reports=reports)


def agree(data,rows):
    require(data['inputs']==fingerprint(rows) and tuple(data['reports'])==NAMES)
    answers=data['reports']['spawn']['decisions']
    for name,info in data['reports'].items():
        require(info['decisions']==answers)
    for b,line in zip(rows,answers,strict=True):
        check(b,line)
        require(0<line[0]<=10000 and line[1]>0)
    return dict(inputs=data['inputs'],decisions=answers,
                builds={k:v['engine'] for k,v in data['reports'].items()})


def schedule():
    for mode,rounds in MODES:
        for rnd in range(rounds):
            for pos in range(6):
                for name in ORDER[(rnd+pos)%6]:
                    yield mode,rnd,pos,name


def measure(work,rows):
    require(os.sched_getaffinity(0)=={6})
    paths=binaries(work)
    results=[]
    with ExitStack() as stack:
        engines={k:stack.enter_context(Engine(p)) for k,p in paths.items()}
        for mode,rnd,pos,name in schedule():
            if pos==0:
                engines[name].reset()
            line,t=engines[name].go(rows[pos],mode)
            results.append([mode,rnd,pos,name,line,t])
    return dict(cpu=6,inputs=fingerprint(rows[:6]),builds={k:digest(p) for k,p in paths.items()},samples=results)


def stats(batch):
    def describe(values):
        v=sorted(values)
        return [round(x/1000,3) for x in (median(v),v[ceil(.95*len(v))-1],max(v))]
    fields=('dispatch','history','position','table','initialization','startup','response')
    columns=[[] for _ in fields]
    for line,t in batch:
        wake,enter,board,table,root,end=t
        require(0<=wake<=enter and min(board,table,root)>=0 and enter+board+table+root<=end+500)
        for col,x in zip(columns,[wake,enter-wake,board,table,root,enter+board+table+root,end],strict=True):
            col.append(x)
    return dict(count=len(batch),no_nodes=sum(v[0]==0 for v,_ in batch),
                no_depth=sum(v[1]==0 for v,_ in batch),median_nodes=median(v[0] for v,_ in batch),
                us={k:describe(c) for k,c in zip(fields,columns,strict=True)})


def audit(record,proof,rows):
    require(record['cpu']==6 and record['inputs']==fingerprint(rows[:6]))
    require(proof['inputs']==fingerprint(rows) and record['builds']==proof['builds'])
    require(len(set(record['builds'].values()))==len(NAMES))
    for b,line in zip(rows,proof['decisions'],strict=True):
        check(b,line)
        require(0<line[0]<=10000 and line[1]>0)
    seen={}
    for want,row in zip(schedule(),record['samples'],strict=True):
        mode,rnd,i,name,line,t=row
        require(want==(mode,rnd,i,name))
        check(rows[i],line)
        if mode.startswith('nodes'):
            require(0<line[0]<=12000 and line[1]>0)
            require(seen.setdefault(i,line)==line)
    out={}
    for mode,_ in MODES:
        out[mode]={}
        for name in NAMES:
            out[mode][name]={}
            for phase in ('first','remaining','all'):
                batch=[(v,t) for m,r,i,k,v,t in record['samples'] if m==mode and k==name
                       and (phase=='all' or (i==0)==(phase=='first'))]
                out[mode][name][phase]=stats(batch)
    return out


if __name__=='__main__':
    op=sys.argv[1]
    folder=Path(sys.argv[2])
    rows=positions()
    if op=='--fixed':
        data=fixed(folder,rows)
        with (folder/'native-raw.json').open('x') as f:
            json.dump(data,f)
        result=agree(data,rows)
    elif op=='--measure':
        result=measure(folder,rows)
    elif op=='--audit':
        result=audit(load(folder/'times.json'),load(folder/'native.json'),rows)
    else:
        raise ValueError(op)
    print(json.dumps(result,separators=(',',':')) if op!='--audit' else json.dumps(result,indent=2))
