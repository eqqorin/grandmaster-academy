"""Capture the local artifacts and fixed plan before playing any game."""
from pathlib import Path
import json
import sys
from prepare import HERE, digest, require


def load(p):
    return json.loads(p.read_text())


def freeze(work, ref):
    old=HERE.parent/'rookrace/lanes'
    previous=load(old/'screen.json')
    trial=work/'trial'
    hashes=[previous['engines'][0],digest(trial/'target/release/uci'),digest(ref),previous['engines'][1]]
    require(hashes[2]==previous['engines'][2])
    require(load(HERE/'times.json')['hashes']==[hashes[3],hashes[1]])
    require(load(HERE/'latency.json')['keep'])
    require((trial/'parity.txt').read_text()==(HERE.parent/'escapes/parity.txt').read_text())
    selected=(work/'keep.txt').read_text().strip()
    require(selected in ('True','False'))
    files=sorted(p.name for p in HERE.iterdir() if p.is_file() and p.name not in ('screen.json','MATCH.md'))
    files+=['../races/replay.mjs','../races/tactics.mjs','../races/source.mjs',
            '../rookrace/lanes/series.json','../rookrace/lanes/cumulative.json','../rookrace/lanes/screen.json',
            '../rookrace/lanes/small.py','../dispatch/probe.py','../dispatch/scan.rs','../dispatch/grid.rs',
            '../levers/legals.py','../escapes/keys.py','../escapes/compose.py','../../scripts/gauntlet.py']
    return dict(engines=hashes,wasm=digest(trial/'wasmcheck/wasm/gma_engine_bg.wasm'),
                prior=digest(old/'series.json'),book=digest(old.parent/'development.pgn'),
                tie=selected=='True',instrumented=digest(work/'instrumented.py'),
                sources={k:digest(HERE/k) for k in files})


if __name__=='__main__':
    screen=freeze(*map(Path,sys.argv[1:]))
    with (HERE/'screen.json').open('x') as file:
        print(json.dumps(screen,indent=2),file=file)
    selection='positional tie break' if screen['tie'] else 'original emergency policy'
    with (HERE/'MATCH.md').open('x') as file:
        print(f"""# First iteration development match

The [plan](PLAN.md) governs candidate selection. Use the tagged private
table and the {selection}.

| SHA-256 input | Digest |
| --- | --- |
| [Frozen manifest](screen.json) | {digest(HERE/'screen.json')} |
| Crownforge native | {screen['engines'][1]} |
| Stockfish 19 native | {screen['engines'][2]} |
| [Synthetic opening book](../rookrace/development.pgn) | {screen['book']} |
| [Earlier record](../rookrace/lanes/series.json) | {screen['prior']} |

Play 24 games with colors reversed at offsets 12 through 23 inclusive
after 16 plies. Run a single pair at a time on CPU 6, one search thread
each, with 150 ms requested per move. Use native Stockfish 19 with
Skill Level 20, UCI_LimitStrength false, nn-1a298aa575a0.nnue and
pondering off. Enable stage logging for Crownforge. Preserve all games
and timing failures. Zero depth or nodes fails reliability. Recheck
every such Crownforge turn at the four [fixed budgets](delay.py).
Independently replay the PGN. This series cannot establish a rating
or superiority and cannot authorize promotion or deployment.""",file=file)
