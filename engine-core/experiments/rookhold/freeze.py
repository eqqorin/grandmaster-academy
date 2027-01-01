"""Validate both trials and bind the development games to the completed tests."""
from pathlib import Path
import json
import sys
import subprocess
import re
from promotion import HERE,load,digest,require


def freeze(work,control,ref):
    prev=HERE.parent/'pawnfilter'
    require(load(HERE/'choice.json')['arm']=='trial')
    require(load(HERE/'validation.json')==dict(examples=[],legal=9031524,draws=1212140,
                                              flags=1155890,false=0,illegal=0))
    total=load(HERE/'keys.json')
    masks=load(HERE/'masks.json')['masks']
    require(sum(x['rows'] for x in masks)==total['exercises']==load(HERE/'answers.json')['total'][0])
    require(sum(x['moves'] for x in masks)==total['total']['checked_moves'])
    require(total['prior']==load(prev/'keys.json')['cumulative'] and total['cumulative']==50735783)
    builds={}
    for name,d in [('trial',work),('cut',work/'cut')]:
        p=d/'trial'
        web=p/'wasmcheck/wasm/gma_engine_bg.wasm'
        tests=[int(n) for n in re.findall(r'test result: ok. (\d+) passed',(d/'tests.log').read_text())]
        require(sum(tests)==75 and (p/'parity.txt').read_bytes()==(HERE.parent/'escapes/parity.txt').read_bytes())
        require('Finished' in (d/'lint.log').read_text())
        keys=[digest(p/'target/release/uci'),digest(web)]
        for path in (name,'reserve-'+name,name+'-cases','web-'+name):
            require(load(HERE/(path+'.json'))['engine']==keys[0])
        validation=load(HERE/('web-'+name+'.json'))
        require(validation['matched']==768 and validation['wasm']==keys[1])
        require(digest(p/'src/hold.rs')==digest(HERE/'hold.rs'))
        builds[name]=dict(engine=keys[0],wasm=keys[1],tests=tests,search=digest(p/'src/search.rs'),
                          gzip=len(subprocess.check_output(['gzip','-9','-nc',web])),
                          table=digest(p/'draws.bin'))
    parent=digest(control)
    for s in ('parent','parent-cases','reserve-parent'):
        require(load(HERE/(s+'.json'))['engine']==parent)
    hashes=[parent,builds['trial']['engine'],digest(ref),parent]
    require(hashes[2]==load(prev/'lock.json')['engines'][2])
    require(hashes[1]==load(HERE/'choice.json')['engine'])
    book=digest(HERE/'development.pgn')
    require(book==load(HERE/'book.json')['sha256'])
    prior=digest(prev/'series.json')
    scripts=HERE.parents[1]/'scripts'
    sources={p.name:digest(p) for p in sorted(HERE.iterdir()) if p.is_file() and
             p.name not in ('MATCH.md','lock.json','README.md','series.json','verified.json',
                            'matches.json','paired.json','replay.json','tactics.json','cumulative.json',
                            'all-external.json') and not p.name.startswith('rookhold-')}
    info=dict(engines=hashes,builds=builds,book=book,prior=prior,
              driver=digest(scripts/'gauntlet.py'),sources=sources)
    with (HERE/'lock.json').open('x') as f:
        print(json.dumps(info,indent=2),file=f)
    with (HERE/'MATCH.md').open('x') as f:
        print(f"""# Development matches after the draw study

The static trial tied the early exit on the original sample. Keep the
preselected arm. It trailed the control on both samples. This short
match is diagnostic and cannot promote a build.

1. Play openings 1–12 twice against full native Stockfish 19.
   Alternate colors with the same opening per pair, 150 ms per move
   each, one thread each pinned to CPU 6, max skill 20, strength limiting
   disabled, no pondering, same machine. Keep the normal timing logs.
2. Play openings 13–32 twice against the integrated default at
   24,000 nodes per side per move. Two workers, same paired scheme.
3. Finish both schedules. Retain timing failures and losses. All games
   use the unchanged runner, its automatic board outcomes and draw rules.
   No adjudication based on score. Replay with python-chess and chess.js.
   Record any verified win individually with both engine hashes and PGN.
   Report paired scores, with no Elo claim.
4. Reserve openings 33–64. Retire the previous book at offset 216.

All SHA-256 digests below bind this plan before the first game.

* Trial {hashes[1]}
* Stockfish {hashes[2]}
* Control {hashes[3]}
* Book {book}
* Prior {prior}
* Inputs {digest(HERE/'lock.json')}""",file=f)


if __name__=='__main__':
    freeze(*map(Path,sys.argv[1:]))
