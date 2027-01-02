"""Compare every legal quiet move, its sort key and its quantized value."""
from pathlib import Path
from hashlib import sha256
import sys,json,subprocess
import numpy as np
from fit import read,raw,source
from sampling import HERE,load,require,digest


def parity(work):
    binary=work/'trial/target/release/prior_probe'
    chosen=load(HERE/'selection.json')
    weights=np.load(work/'weights.npy',allow_pickle=False)
    require(chosen['values']==digest(work/'weights.npy'))
    require(source(weights)==(HERE/'weights.rs').read_text())
    features,rows,moves=read(work)
    values=raw(weights,features)
    stream=subprocess.check_output([binary],input=''.join(r[3]+'\n' for r in rows).encode())
    cursor=0
    flat=np.frombuffer(stream,dtype='<i2')
    for row in rows:
        i,n=row[4:6]
        require(flat[cursor]==n)
        cursor+=1
        sample=flat[cursor:cursor+n*2].reshape(-1,2)
        if not np.array_equal(sample[:,0],moves[i:i+n]) or not np.array_equal(sample[:,1],values[i:i+n]):
            raise ValueError(f'Parity failure for {row[0]} at offset {i}')
        cursor+=n*2
    require(cursor==len(flat))
    return dict(probe=digest(binary),positions=len(rows),moves=len(moves),weights=digest(HERE/'weights.rs'),
                bytes=len(stream),sha256=sha256(stream).hexdigest(),min=int(values.min()),max=int(values.max()))


if __name__=='__main__':
    print(json.dumps(parity(Path(sys.argv[1])),indent=2))
