"""Capture the local artifacts and fixed plan before playing any game."""
from pathlib import Path
import json
import sys
from examples import HERE, digest, require


def load(p):
    return json.loads(p.read_text())


def freeze(work, ref):
    old=HERE.parent/'firstpass'
    previous=load(old/'screen.json')
    trial=work/'trial'
    hashes=[previous['engines'][0],digest(trial/'target/release/uci'),digest(ref),previous['engines'][1]]
    require(hashes[2]==previous['engines'][2])
    require(hashes[1]==load(HERE/'build.json')['uci'])
    require((trial/'parity.txt').read_text()==(HERE.parent/'escapes/parity.txt').read_text())
    require(load(HERE/'comparison.json')['weights']==digest(HERE/'weights.rs'))
    require(load(HERE/'diagnostic.json')['engines']==hashes[1:3])
    files=sorted(p.name for p in HERE.iterdir() if p.is_file() and p.name not in ('screen.json','MATCH.md'))
    files+=['../races/replay.mjs','../races/tactics.mjs','../races/study.py',
            '../firstpass/series.json','../firstpass/cumulative.json','../firstpass/screen.json',
            '../firstpass/starts.py','../firstpass/starts.json','../firstpass/opening.json',
            '../firstpass/instrument.py','../firstpass/delay.py','../pawnnet/inputs.json',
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
        print(f"""# Quiet pairs development matches

Follow the [plan](PLAN.md) with [validation selection](selection.json)
and all four identity checks below. The current build only changes
search evaluation in the scratch copy.

| SHA-256 input | Digest |
| --- | --- |
| [Frozen manifest](screen.json) | {digest(HERE/'screen.json')} |
| Crownforge native | {screen['engines'][1]} |
| Firstpass parent | {screen['engines'][3]} |
| Frozen search weights | {screen['weights']} |
| Stockfish 19 native | {screen['engines'][2]} |
| [Synthetic opening book](../rookrace/development.pgn) | {screen['book']} |
| [Earlier record](../firstpass/series.json) | {screen['prior']} |

Play 24 games with colors reversed at offsets 24 through 35 inclusive
after 16 plies. Run a single pair at a time on CPU 6, one search thread
each, with 150 ms requested per move. Use native Stockfish 19 with
Skill Level 20, UCI_LimitStrength false, nn-1a298aa575a0.nnue and
pondering off. Enable stage logging for Crownforge. Preserve all games
and timing failures. Zero depth or nodes fails reliability. Recheck
every such Crownforge turn at the four [fixed budgets](delay.py).
Next play the same build against firstpass at offsets 36 through 55,
both colors, 24,000 nodes per move each, two workers. Never interrupt
a schedule on account of a win or loss. Independently replay both
PGNs. These games cannot establish a rating
or superiority and cannot authorize promotion or deployment.""",file=file)
