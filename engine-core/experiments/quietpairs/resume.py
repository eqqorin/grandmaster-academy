"""Resume after a confirmed executor interruption at complete, flushed pair boundaries.

Call only once the previous process has exited. Keep original logs and all
suffixes unchanged in scratch. Finish any pair lacking a saved result with
the same driver. Never overwrite evidence or alter a complete pair.
"""
from pathlib import Path
import sys,json
import subprocess as sp
from importlib.util import spec_from_file_location,module_from_spec
from run import HERE,SCHEDULE,BOOK,SCRIPTS,validate,archive,digest,require,load


def reader(src):
    spec=spec_from_file_location('paired_driver',src)
    engine=module_from_spec(spec)
    spec.loader.exec_module(engine)
    return engine


def inspect(path,driver,expected):
    raw=path.read_bytes()
    lines=raw.splitlines(keepends=True)
    require(lines and all(line.endswith(b'\n') for line in lines))
    header,*rows=map(json.loads,lines)
    require(header==expected)
    summary=None
    if rows and 'complete' in rows[-1]:
        summary=rows.pop()
        require(len(rows)==header['pairs'] and summary=={'complete':True,**driver.summarize(rows)})
    require(len(rows)<=header['pairs'])
    for i,r in enumerate(rows,header['offset']):
        require(r['index']==i and [g['white'] for g in r['games']]==[i%2,1-i%2])
        require(r.get('reference')==(load(HERE.parent/'firstpass/verified.json')['reference']
                                      if header['full_reference'] else None))
    return rows,lines[1:1+len(rows)],summary


def resume(origin,dest,ref,trial,parent):
    require(origin.resolve()!=dest.resolve() and origin.is_dir() and not dest.exists())
    hashes=validate(ref)
    require([digest(trial),digest(parent)]==[hashes[1],hashes[3]])
    timed=origin.parent/'instrumented.py'
    require(digest(timed)==load(HERE/'screen.json')['instrumented'])
    dest.mkdir()
    records={}
    for tag,start,count,i in SCHEDULE:
        external=i==2
        src=timed if external else SCRIPTS/'gauntlet.py'
        driver=reader(src)
        original=origin/(tag+'.jsonl')
        target=dest/original.name
        header=dict(pairs=count,offset=start,jobs=1 if external else 2,
                    nodes=None if external else 24000,per_move_search=True,ms=150 if external else None,
                    full_reference=external,book_sha256=digest(BOOK),engine_sha256=[hashes[1],hashes[i]])
        require(original.exists() or not external)
        prev,raw,done=inspect(original,driver,header) if original.exists() else ([],[],None)
        saved=len(prev)
        require((external and saved>=3) or not external)
        proof=dict(saved=saved,prefix=digest(original) if original.exists() else None,
                   first_unrecorded=start+saved,remaining=count-saved)
        if saved<count:
            part=dest/(tag+'.suffix')
            command=(['taskset','-c','6',sys.executable,src,trial,ref,'--jobs','1',
                      '--ms','150','--full-reference'] if external else
                     [sys.executable,src,trial,parent,'--jobs','2','--nodes','24000'])
            sp.run(command+['--book',BOOK,'--pairs',str(count-saved),'--offset',str(start+saved),
                            '--out',part],check=True)
            missing,more,completed=inspect(part,driver,{**header,'offset':start+saved,'pairs':count-saved})
            require(completed and len(missing)==count-saved)
            proof['suffix']=digest(part)
            raw.extend(more)
            prev.extend(missing)
        summary={'complete':True,**driver.summarize(prev)}
        def encode(value):
            return (json.dumps(value,separators=(',',':'))+'\n').encode()
        with target.open('xb') as f:
            f.write(encode(header))
            f.writelines(raw)
            f.write(encode(summary))
        require(inspect(target,driver,header)[2]==summary)
        if original.exists():
            require(proof['prefix']==digest(original) and target.read_bytes().startswith(original.read_bytes()))
        text=archive(target,BOOK)
        with target.with_suffix('.pgn').open('x') as f:
            f.write(text)
        if original.with_suffix('.pgn').exists():
            require(text==original.with_suffix('.pgn').read_text())
        records[tag]=dict(**proof,joined=digest(target),summary=summary)
    with (dest/'recovery.json').open('x') as f:
        print(json.dumps(records,indent=2),file=f)


if __name__=='__main__':
    resume(*map(Path,sys.argv[1:]))
