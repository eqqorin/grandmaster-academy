"""Capture the local artifacts and fixed plan before playing any game."""
from pathlib import Path
import json
import sys
from sampling import HERE, digest, require


def load(p):
    return json.loads(p.read_text())


def freeze(work, ref):
    old=HERE.parent/'quietpairs'
    previous=load(old/'screen.json')
    trial=work/'trial'
    hashes=[previous['engines'][0],digest(trial/'target/release/uci'),digest(ref),previous['engines'][3]]
    require(hashes[2]==previous['engines'][2])
    require(hashes[1]==load(HERE/'build.json')['uci'])
    require((trial/'parity.txt').read_text()==(HERE.parent/'escapes/parity.txt').read_text())
    require(load(HERE/'parity.json')['weights']==load(HERE/'selection.json')['weights']==digest(HERE/'weights.rs'))
    require(load(HERE/'decisions.json')['engines']==hashes[1:3])
    files=sorted(p.name for p in HERE.iterdir() if p.is_file() and p.name not in ('screen.json','MATCH.md'))
    files+=['../races/replay.mjs','../races/tactics.mjs','../races/study.py',
            '../quietpairs/series.json','../quietpairs/cumulative.json','../quietpairs/screen.json',
            '../quietpairs/revisit.py','../quietpairs/revisit.json','../quietpairs/confirmed.json',
            '../quietpairs/early.py','../quietpairs/early.json','../quietpairs/slips.json',
            '../quietpairs/diagnostic.py','../quietpairs/verified.json','../quietpairs/labels.json',
            '../quietpairs/sampling.json','../quietpairs/examples.py','../quietpairs/teacher.py',
            '../quietpairs/castle/moves.json','../quietpairs/castle/extra.json','../quietpairs/contact/extra.json',
            '../firstpass/starts.py','../firstpass/screen.json','../firstpass/instrument.py','../firstpass/delay.py','../pawnnet/inputs.json',
            '../levers/match.py','../escapes/archive.py','../../scripts/gauntlet.py','../../../assets/chess.mjs']
    return dict(engines=hashes,wasm=digest(trial/'wasmcheck/wasm/gma_engine_bg.wasm'),
                prior=digest(old/'series.json'),book=digest(HERE.parent/'rookrace/development.pgn'),
                weights=digest(HERE/'weights.rs'),instrumented=digest(work/'instrumented.py'),
                sources={k:digest(HERE/k) for k in files})


if __name__=='__main__':
    screen=freeze(*map(Path,sys.argv[1:]))
    with (HERE/'screen.json').open('x') as file:
        print(json.dumps(screen,indent=2),file=file)
    with (HERE/'MATCH.md').open('x') as file:
        print(f"""# Learned quiet move order matches

Follow the [plan](PLAN.md) with [validation selection](selection.json)
and the pinned inputs below. This build changes early move order in
a scratch copy of the firstpass engine.

| SHA-256 input | Digest |
| --- | --- |
| [Frozen manifest](screen.json) | {digest(HERE/'screen.json')} |
| Crownforge native | {screen['engines'][1]} |
| Firstpass parent | {screen['engines'][3]} |
| Frozen search weights | {screen['weights']} |
| Stockfish 19 native | {screen['engines'][2]} |
| [Synthetic opening book](../rookrace/development.pgn) | {screen['book']} |
| [Earlier record](../quietpairs/series.json) | {screen['prior']} |

Play 24 games with colors reversed at offsets 56 through 67 inclusive
after 16 plies. Run a single pair at a time on CPU 6, one search thread
each, with 150 ms requested per move. Use native Stockfish 19 with
Skill Level 20, UCI_LimitStrength false, nn-1a298aa575a0.nnue and
pondering off. Enable stage logging for Crownforge. Preserve all games
and timing failures. Zero depth or nodes fails reliability. Recheck
every such Crownforge turn at the four [fixed budgets](delay.py).
Next play the same build against firstpass at offsets 68 through 87,
both colors, 24,000 nodes per move each, two workers. Never interrupt
a schedule on account of a win or loss. Independently replay both
PGNs. These games cannot establish a rating
or superiority and cannot authorize promotion or deployment.""",file=file)
