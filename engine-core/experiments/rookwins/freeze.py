"""Predeclare the capture-only rematch. Offline tests, no changes to production."""
from pathlib import Path
import json
import sys
import re
from common import HERE,digest,load,require

OLD=HERE.parent/'rookhold'


def freeze(c,control,ref):
    p=c/'trial'
    a=load(OLD/'lock.json')
    hashes=[digest(control),digest(p/'target/release/uci'),digest(ref),digest(control)]
    require(a['engines'][2:]==hashes[2:] and a['engines'][1]!=hashes[1])
    web=load(OLD/'web-capture.json')
    require(web['engine']==hashes[1] and web['wasm']==digest(p/'wasmcheck/wasm/gma_engine_bg.wasm'))
    require(sum(group['matched'] for group in web['sets'].values())==2304)
    require(load(OLD/'capture.json')['engine']==hashes[1])
    require(load(OLD/'certificate.json')['false']==0)
    require(digest(p/'wins.bin')=='3dbb8a6632e0e17fbfcf74252ac897e514ae155c052a3b11414b8303cf51ce43')
    require(load(OLD/'emergency.json')['total']['loss']==0)
    tests=[int(n) for n in re.findall(r'test result: ok. (\d+) passed',(c/'tests.log').read_text())]
    require(sum(tests)==74 and 'Finished' in (c/'lint.log').read_text())
    require((p/'parity.txt').read_text()==(HERE.parent/'escapes/parity.txt').read_text())
    require(load(OLD/'series.json')['next_offset']==32)
    prior=digest(OLD/'series.json')
    book=digest(OLD/'development.pgn')
    require(book==a['book'])
    driver=digest(HERE.parents[1]/'scripts/gauntlet.py')
    require(driver==a['driver'])
    scripts=('common.py','delay.py','splits.py','run.py','recount.py','source.mjs',
             'reach.py','replay.py','freeze.py')
    files=('capture.sh','conversion.py','win_test.rs','trade.py','web-capture.json',
           'capture-cases.json','captured.json','emergency.json','certificate.json')
    data=dict(engines=hashes,wasm=web['wasm'],table=digest(p/'wins.bin'),prior=prior,
              driver=driver,book=book,tests=tests,
              generated={k:digest(p/'src'/k) for k in ('win.rs','search.rs','search/emergency.rs')},
              sources={k:digest(HERE/k) for k in scripts}|{'../rookhold/'+k:digest(OLD/k) for k in files})
    with (HERE/'lock.json').open('x') as f:
        print(json.dumps(data,indent=2),file=f)
    with (HERE/'MATCH.md').open('x') as f:
        print(f"""# Winning-capture development games

[Previous study](../rookhold/README.md) at 8476d70c16ed614953a8b56f7fc0f2fef0a6cd1f.
Use its separate capture build, which has no draw markers. Test the
rule on untouched paired openings, even though this exact trade might
never occur on the board. This is an exploratory match. Do not release
based on these results or extrapolate an Elo rating.

1. Use the remaining book offsets 32–43 for 12 pairs against native
   Stockfish 19, one thread per side, same CPU 6, 150 ms per side per
   move, Skill Level 20, UCI limit disabled, pondering off. Use the
   default network. No handicaps.
2. Use offsets 44–63 for 20 pairs against the integrated control at
   24,000 nodes per move each, two jobs. Both schedules use each
   opening once with colors reversed. Use the unchanged game runner
   and actual rule-based terminations. Never stop a pair after a win.
3. Preserve all stored pairs including timing failures. Retain logs,
   PGNs, hash checks and two independent replays. Assess whether the
   builds ever diverge and check the frequency of the trade on the
   board. A single game win is a milestone only. Any claim of superior
   strength needs a distinct powered test and independent replication.
4. Retire the entire book after offset 63.

SHA-256 digests

* Trial {hashes[1]}
* Control {hashes[3]}
* Native opponent {hashes[2]}
* Book {book}
* Prior record {prior}
* Inputs {digest(HERE/'lock.json')}""",file=f)


if __name__=='__main__':
    freeze(*map(Path,sys.argv[1:]))
