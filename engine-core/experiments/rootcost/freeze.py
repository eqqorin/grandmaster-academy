"""Capture the local artifacts and fixed plan before playing any game."""
from pathlib import Path
import json
import sys
from inputs import HERE, digest, require


def load(p):
    return json.loads(p.read_text())


def freeze(work, ref):
    old=HERE.parent/'leaves'
    previous=load(old/'screen.json')
    trial=work/'trial'
    hashes=[previous['engines'][0],digest(trial/'target/release/uci'),digest(ref),previous['engines'][3]]
    require(hashes[2]==previous['engines'][2])
    pin=load(HERE/'lock.json')
    result=load(HERE/'summary.json')
    require(hashes[1:]==[pin['native'],pin['ref'],pin['parent']])
    require(pin['source']==digest(trial/'src/search.rs') and len(pin['tests'])==77)
    require(digest(trial/'src/search/cost.rs')==digest(HERE/'cost.rs'))
    require(pin['book']==digest(HERE.parent/'rookrace/development.pgn'))
    require(result['pin']==digest(HERE/'lock.json') and result['advance'])
    require(result['moves']==digest(HERE/'moves.json') and result['scores']==digest(HERE/'scores.json'))
    require(result['openings']==96 and result['changed']==26)
    for name,h in pin['files'].items():
        require(h==digest(HERE/name))
    require(load(old/'series.json')['next_offset']==152)
    require((trial/'parity.txt').read_text()==(HERE.parent/'escapes/parity.txt').read_text())
    names=('PLAN.md','SCHEDULE.md','build.py','cost.rs','study.py','moves.json','scores.json','lock.json',
           'summary.json','parity.txt','delay.py','replay.py','stages.py','run.py','inputs.py',
           'recount.py','source.mjs','freeze.py','splits.py')
    files=sorted(names)
    files+=['../races/replay.mjs','../races/tactics.mjs','../races/study.py',
            '../leaves/series.json','../leaves/cumulative.json','../leaves/screen.json',
            '../leaves/verified.json','../leaves/all-external.json','../leaves/delay.py',
            '../rookrace/parity.sh','../firstpass/screen.json','../firstpass/instrument.py',
            '../firstpass/tests.json','../levers/match.py','../escapes/archive.py',
            '../../scripts/gauntlet.py','../../../assets/chess.mjs']
    return dict(engines=hashes,wasm=digest(trial/'wasmcheck/wasm/gma_engine_bg.wasm'),
                prior=digest(old/'series.json'),book=digest(HERE.parent/'rookrace/development.pgn'),
                rule=digest(HERE/'cost.rs'),instrumented=digest(work/'instrumented.py'),
                sources={k:digest(HERE/k) for k in files})


if __name__=='__main__':
    screen=freeze(*map(Path,sys.argv[1:]))
    with (HERE/'screen.json').open('x') as file:
        print(json.dumps(screen,indent=2),file=file)
    with (HERE/'MATCH.md').open('x') as file:
        print(f"""# Root ordering matches

The [game schedule](SCHEDULE.md) follows the [development pilot](summary.json).
Only quiet root move ordering changes.

| SHA-256 input | Digest |
| --- | --- |
| [Frozen manifest](screen.json) | {digest(HERE/'screen.json')} |
| Crownforge native | {screen['engines'][1]} |
| Firstpass parent | {screen['engines'][3]} |
| Root ordering | {screen['rule']} |
| Stockfish 19 native | {screen['engines'][2]} |
| [Synthetic opening book](../rookrace/development.pgn) | {screen['book']} |
| [Earlier record](../leaves/series.json) | {screen['prior']} |

Play 24 games with colors reversed at offsets 152 through 163 inclusive
after 16 plies. Run a single pair at a time on CPU 6, one search thread
each, with 150 ms requested per move. Use native Stockfish 19 with
Skill Level 20, UCI_LimitStrength false, nn-1a298aa575a0.nnue and
pondering off. Enable stage logging for Crownforge. Preserve all games
and timing failures. Zero depth or nodes fails reliability. Recheck
every such Crownforge turn at the four [fixed budgets](delay.py).
Next play the same build against firstpass at offsets 164 through 183,
both colors, 24,000 nodes per move each, two workers. Never interrupt
a schedule on account of a win or loss. Independently replay both
PGNs. These games cannot establish a rating
or superiority and cannot authorize promotion or deployment.""",file=file)
