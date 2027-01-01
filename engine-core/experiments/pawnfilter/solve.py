"""Score the full emergency policies, then run the fixed stratified sample."""
from collections import Counter,defaultdict
import json
from pathlib import Path
import subprocess as sp
import sys
from promotion import HERE,diagram,digest,require,load,keys
BASE=HERE.parent/'firstpass'
sys.path.insert(0,str(BASE))
import answers
sys.path.insert(0,str(HERE.parent/'dispatch'))
from probe import Engine,check


def evaluate(work,scanner):
    labels=load(BASE/'answers.json')
    tools=[scanner/n for n in ('scan','budget')]
    require(list(map(digest,tools))==[labels['scanner'],labels['driver']])
    return answers.scan(work/'promotion',work/'responses',*tools,
                        labels=HERE/'keys.json',decode=diagram)


def run(budget,engine):
    reference=load(HERE/'keys.json')
    require(digest(engine)==load(HERE/'fixed.json')['builds']['base']['engine'])
    require(digest(budget)==load(BASE/'compare.json')['budget'])
    positions=[diagram(bytes.fromhex(k))[0] for k in reference['keys']]
    request=''.join(b.fen()+'\n' for b in positions)
    choices=sp.check_output([budget],text=True,input=request).splitlines()
    samples=[]
    with Engine(engine) as e:
        for b,pair in zip(positions,choices,strict=True):
            e.reset()
            line,_=e.go(b,'nodes 12000')
            samples.append([pair.split()[1],line])
    data=dict(engine=digest(engine),budget=digest(budget),
              labels=digest(HERE/'keys.json'),nodes=12000,samples=samples)
    return data


def analyze(data):
    keysfile=HERE/'keys.json'
    ref=load(keysfile)
    require(data['labels']==digest(keysfile) and data['nodes']==12000)
    require(data['engine']==load(HERE/'fixed.json')['builds']['base']['engine'])
    require(data['budget']==load(BASE/'compare.json')['budget'])
    groups=defaultdict(Counter)
    total=Counter()
    misses={}
    for key,(fallback,line) in zip(ref['keys'],data['samples'],strict=True):
        row=bytes.fromhex(key)
        b,solution,_=diagram(row)
        check(b,line)
        require(0<line[0]<=data['nodes'] and line[1]>0)
        a=b.parse_uci(fallback)==solution
        m=b.parse_uci(line[-1].split()[0])
        c=m==solution
        group=keys.group(row)
        stats=Counter(positions=1,fallback=int(a),searched=int(c),gains=int(c and not a),
                      regressions=int(a and not c),nodes=line[0])
        groups[group].update(stats)
        total.update(stats)
        if not c and group not in misses:
            misses[group]=dict(key=key,fen=b.fen(),best=b.san(solution),played=b.san(m))
    require(total['positions']==ref['sample'])
    require(all(len_['positions']==min(ref['classes'][k],128) for k,len_ in groups.items()))
    return dict(total=total,classes=dict(sorted(groups.items())),first_misses=misses)


if __name__=='__main__':
    if sys.argv[1]=='--answers':
        print(json.dumps(evaluate(*map(Path,sys.argv[2:])),indent=2))
    elif sys.argv[1]=='--sample':
        data=run(*map(Path,sys.argv[2:]))
        analyze(data)
        print(json.dumps(data,separators=(',',':')))
    elif sys.argv[1:] == ['--audit']:
        print(json.dumps(analyze(load(HERE/'sample.json')),indent=2))
    else:
        raise ValueError('mode')
