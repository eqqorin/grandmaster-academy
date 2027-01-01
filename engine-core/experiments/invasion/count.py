"""Keep generator inputs, new exercises, and repeated search work separate."""
from common import HERE,digest,require,load
from collections import Counter
from pathlib import Path
import sys,re,json


def count():
    old=HERE.parent/'rookhold/README.md'
    require('**50,735,783**' in old.read_text())
    groups={}
    seen=set()
    for log,labels,keys in [('progress','validated','keys'),('reserve','reserve','reserve'),('queen','queen','queen')]:
        stop,screened,n=map(int,(HERE/(log+'.log')).read_text().splitlines()[-1].split())
        raw=HERE/(keys+'.txt')
        proof=load(HERE/(labels+'.json'))
        require(proof['sha256']==digest(raw) and len(proof['lines'])==proof['exercises']==n)
        require(stop==(2 if log=='reserve' else 1)*1048576 and 0<n<=screened<=1048576)
        for s,line in zip(raw.read_text().splitlines(),proof['lines'],strict=True):
            index,_,fen,answer=s.split('|')
            key=tuple(fen.split()[:4])
            require(key not in seen and line['key']==answer and line['n']==int(index))
            require(sum(ch.isalpha() for ch in key[0])==7 and key[1:]==('w','-','-'))
            seen.add(key)
        require(proof['defenses']==sum(len(x['answers']) for x in proof['lines']))
        groups[keys]=dict(generated=1048576,screened=screened,unique=n,defenses=proof['defenses'],
                          other_first_moves=proof['alternative_roots'],sha256=proof['sha256'])
    total=Counter()
    for data in groups.values():total.update({k:v for k,v in data.items() if type(v)==int})
    require(len(seen)==total['unique'])
    # Only the searches on the synthetic sets. Count the initial control once.
    s=load(HERE/'solutions.json')
    follow=load(HERE/'boundary.json')
    guard=load(HERE/'searches.json')
    commands=[*s,follow['first'],*follow['second'],guard['first'],*guard['queen']]
    tests=[a for file in commands for _,rows in file['results'] for a in rows]
    require(len(tests)==3*(4*groups['keys']['unique']+2*groups['reserve']['unique']+3*groups['queen']['unique']))
    return dict(groups=groups,added=total,prior=50735783,prior_readme=digest(old),
                total_unique=50735783+len(seen),native_tests=len(tests),
                reported_native_nodes=sum(a[0] for a in tests))


def checks(d):
    lock=load(HERE/'lock.json')
    boundary=load(HERE/'boundary.json')
    extra=load(HERE/'searches.json')
    first=load(HERE/'time.json')
    second=load(HERE/'overhead.json')
    require(first['hashes'][:2]==lock['wasm'])
    require([first['hashes'][0],first['hashes'][2]]==second['hashes'][:2])
    originals=load(HERE/'parent-bank.json')
    prior=set(originals['hits'])
    result={}
    for name,tests,bank,parity,binary,wasm in [
        ('trial','tests','trial-bank','parity',lock['engines'][1],lock['wasm'][1]),
        ('horizon','hTests','edge-bank','edge-parity',boundary['build'],first['hashes'][2]),
        ('guard','gTests','guard-bank','guard-parity',extra['guard'],second['hashes'][2])]:
        path=d/name
        require(digest(path/'target/release/uci')==binary)
        mod=path/'wasmcheck/wasm/gma_engine_bg.wasm'
        require(digest(mod)==wasm)
        log=(d/(tests+'.log')).read_text()
        passed=list(map(int,re.findall(r'test result: ok\. (\d+) passed; 0 failed',log)))
        require(sum(passed)>75 and 'error:' not in log and 'warning:' not in log and 'Finished `dev`' in log)
        require((HERE/(parity+'.txt')).read_text().strip()=='1279 positions matched at 10000 nodes. Perft 4 passed.')
        b=load(HERE/(bank+'.json'))
        require(b['binary']==binary and b['positions']==1279 and b['requested_nodes']==10000)
        require(b['max_nodes']<=10000 and b['bank']==originals['bank'] and len(set(b['hits']))==b['correct'])
        result[name]=dict(binary=binary,wasm=wasm,wasm_bytes=mod.stat().st_size,rust_tests=sum(passed),
                          clippy_warnings=0,perft4=197281,bank=b['correct'],bank_parity=1279,
                          gained=sorted(set(b['hits'])-prior),lost=sorted(prior-set(b['hits'])))
    require(sum(first['checks']+second['checks'])==count()['native_tests'])
    return result


if __name__=='__main__':
    print(json.dumps(checks(Path(sys.argv[1])) if len(sys.argv)>1 else count(),indent=2))
