"""Freeze local hashes and schedule before play."""
from common import HERE, digest, load, require
from pathlib import Path
import re,json,sys

OLD=HERE.parent/'rookwins'
def freeze(d,parent,ref):
    c=d/'compact'
    a=load(OLD/'lock.json')
    engines=[digest(parent),digest(c/'target/release/uci'),digest(ref),digest(parent)]
    require(engines[2:]==a['engines'][2:] and len(set(engines))==3)
    require(engines[1]==load(HERE/'regression.json')['binary'])
    require(engines[1]==load(HERE/'compact-bank.json')['binary'])
    require(engines[0]==load(HERE/'parent-bank.json')['binary'])
    wasm=digest(c/'wasmcheck/wasm/gma_engine_bg.wasm')
    require(wasm=='475bd275ceff0c8e4bd5493b48ae2aaf7748733ee74473050527976e739c7db9')
    test_counts=[int(n) for n in re.findall(r'test result: ok. (\d+) passed',(d/'test.log').read_text())]
    require(sum(test_counts)==74 and 'Finished' in (d/'lint.log').read_text())
    require((c/'parity.txt').read_text()==(HERE.parent/'escapes/parity.txt').read_text())
    fit=load(HERE/'fit.json')
    require(load(HERE/'inference.json')['corrections']==fit['predictions'])
    require(load(HERE/'inference.json')['book_overlap']==0)
    require(load(HERE/'inference.json')['model']==digest(c/'src/eval/fitted.rs'))
    require(load(HERE/'inference.json')['search']==digest(c/'src/eval.rs'))
    require(load(OLD/'series.json')['next_offset']==64)
    prior=digest(OLD/'series.json')
    book=digest(HERE/'development.pgn')
    require(book==load(HERE/'book-check.json')['hash']==load(HERE/'book.json')['sha256'])
    require(len(load(HERE/'book.json')['prior'])==20)
    driver=digest(HERE.parents[1]/'scripts/gauntlet.py')
    require(driver==a['driver'])
    files='PLAN.md prepare.sh fit.py fit.json inject.py verify.py inference.json corpus.json four.rs build.sh regression.json parent-regression.json compact-bank.json parent-bank.json book.json book-check.json openings.py common.py delay.py splits.py run.py recount.py source.mjs replay.py freeze.py'.split()
    locked=dict(engines=engines,wasm=wasm,book=book,driver=driver,prior=prior,tests=test_counts,
        sources={name:digest(HERE/name) for name in files})
    with (HERE/'lock.json').open('x') as out:
        print(json.dumps(locked,indent=2),file=out)
    with (HERE/'MATCH.md').open('x') as out:
        print(f"""# Four-unit model development match

Use only the selected compact model. The near-equal validation weight
is two. Its initial tactical screen returned 1,146 correct at 10,000
nodes against 1,149 for the control. Keep this model offline.

1. Play book offsets 0 through 11 in both colors against full native
   Stockfish 19. Both sides get 150 ms per move, CPU 6 and one thread.
   No pondering, no strength limit, maximum skill 20, default network.
   Play one game at a time and finish all 12 pairs.
2. Play offsets 12 through 31 in both colors against the control,
   24,000 nodes per move each and two concurrent games. Keep all 20 pairs.
3. Use real game endings. Record every game, time anomaly and failed
   search. Replay the archived PGNs twice. Check any win separately.
   The study is exploratory. It cannot establish general superiority
   or satisfy the release gate. No optional stopping.
4. Re-evaluate the first different move per internal pair with 60,000
   and 240,000 reference nodes. Examine any zero-depth turns.
   Reserve offsets 32 through 63 for a different future experiment.

SHA-256

* Compact {engines[1]}
* Control {engines[0]}
* Reference {engines[2]}
* Book {book}
* Earlier record {prior}
* Inputs {digest(HERE/'lock.json')}""",file=out)

if __name__=='__main__':
    freeze(*map(Path,sys.argv[1:]))
