"""Capture the local artifacts and fixed plan before playing any game."""
from pathlib import Path
import json
import sys
from inputs import HERE, digest, require


def load(p):
    return json.loads(p.read_text())


def freeze(work, ref):
    old=HERE.parent/'raids'
    previous=load(old/'screen.json')
    trial=work/'trial'
    hashes=[previous['engines'][0],digest(trial/'target/release/uci'),digest(ref),previous['engines'][3]]
    require(hashes[2]==previous['engines'][2])
    build=load(HERE/'build.json')
    require(hashes[1]==build['uci'] and len(build['tests'])==76)
    require(build['trial_sources']['search.rs']==digest(trial/'src/search.rs'))
    require(build['browser']==digest(trial/'wasmcheck/wasm/gma_engine_bg.wasm'))
    fit=load(HERE/'selection.json')
    result=load(HERE/'assessment.json')
    require(result['probe']==build['probe'] and result['selection']==digest(HERE/'selection.json'))
    require(fit['plan']==digest(HERE/'PLAN.md') and fit['sample']==digest(HERE/'sample.json'))
    require(result['checked']==2*load(HERE/'sample.json')['pairs'])
    require(fit['weights']==digest(HERE/'weights.rs')==digest(trial/'src/pair_params.rs'))
    require(load(old/'series.json')['next_offset']==120)
    require((trial/'parity.txt').read_text()==(HERE.parent/'escapes/parity.txt').read_text())
    names=('PLAN.md','SCHEDULE.md','model.py','build.py','test_model.py','traces.py','assess.py',
           'leaf_probe.rs','probe.rs','weights.rs','sample.json','selection.json','assessment.json',
           'build.json','inventory.py','delay.py','replay.py','stages.py','run.py','inputs.py',
           'recount.py','source.mjs','freeze.py')
    files=sorted(names)
    files+=['../races/replay.mjs','../races/tactics.mjs','../races/study.py',
            '../raids/series.json','../raids/cumulative.json','../raids/screen.json',
            '../raids/verified.json','../raids/all-external.json','../rookrace/parity.sh',
            '../quietpairs/design.py','../quietpairs/teacher.py','../quietpairs/examples.py',
            '../quietpairs/separation.rs','../quietpairs/coefficients.rs','../quietpairs/labels.json',
            '../quietpairs/sampling.json','../firstpass/screen.json','../firstpass/instrument.py',
            '../firstpass/tests.json','../pawnnet/inputs.json','../levers/match.py',
            '../escapes/archive.py','../../scripts/gauntlet.py','../../../assets/chess.mjs']
    return dict(engines=hashes,wasm=digest(trial/'wasmcheck/wasm/gma_engine_bg.wasm'),
                prior=digest(old/'series.json'),book=digest(HERE.parent/'rookrace/development.pgn'),
                weights=digest(HERE/'weights.rs'),instrumented=digest(work/'instrumented.py'),
                sources={k:digest(HERE/k) for k in files})


if __name__=='__main__':
    screen=freeze(*map(Path,sys.argv[1:]))
    with (HERE/'screen.json').open('x') as file:
        print(json.dumps(screen,indent=2),file=file)
    with (HERE/'MATCH.md').open('x') as file:
        print(f"""# Leaf calibration matches

The [game schedule](SCHEDULE.md) follows the [held-out evaluation](assessment.json).
Only the search evaluation is retuned in this experiment.

| SHA-256 input | Digest |
| --- | --- |
| [Frozen manifest](screen.json) | {digest(HERE/'screen.json')} |
| Crownforge native | {screen['engines'][1]} |
| Firstpass parent | {screen['engines'][3]} |
| Selected weights | {screen['weights']} |
| Stockfish 19 native | {screen['engines'][2]} |
| [Synthetic opening book](../rookrace/development.pgn) | {screen['book']} |
| [Earlier record](../raids/series.json) | {screen['prior']} |

Play 24 games with colors reversed at offsets 120 through 131 inclusive
after 16 plies. Run a single pair at a time on CPU 6, one search thread
each, with 150 ms requested per move. Use native Stockfish 19 with
Skill Level 20, UCI_LimitStrength false, nn-1a298aa575a0.nnue and
pondering off. Enable stage logging for Crownforge. Preserve all games
and timing failures. Zero depth or nodes fails reliability. Recheck
every such Crownforge turn at the four [fixed budgets](delay.py).
Next play the same build against firstpass at offsets 132 through 151,
both colors, 24,000 nodes per move each, two workers. Never interrupt
a schedule on account of a win or loss. Independently replay both
PGNs. These games cannot establish a rating
or superiority and cannot authorize promotion or deployment.""",file=file)
