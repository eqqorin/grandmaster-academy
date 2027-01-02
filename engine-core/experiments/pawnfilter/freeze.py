"""Capture the local artifacts and fixed plan before playing any game."""
from pathlib import Path
import json
import sys
from build import HERE, digest, require


def load(p):
    return json.loads(p.read_text())


def freeze(work, ref):
    old=HERE.parent/'rootcost'
    previous=load(old/'screen.json')
    from pilot import audit
    proof=audit()
    require(proof==load(HERE/'compare.json'))
    trial=work/'history/trial'
    hashes=[previous['engines'][0],digest(trial/'target/release/uci'),digest(ref),previous['engines'][3]]
    require(hashes[2]==previous['engines'][2])
    pin=load(HERE/'pilot.json')
    require(hashes[1]==pin['engine'] and hashes[3]==pin['parent'])
    require(pin['movegen']==digest(trial/'src/movegen.rs'))
    require(pin['search']==digest(trial/'src/search.rs') and len(pin['tests'])==78)
    require(load(old/'series.json')['next_offset']==184)
    require((trial/'parity.txt').read_bytes()==(HERE.parent/'escapes/parity.txt').read_bytes())
    require((trial/'parity.txt').read_bytes()==(HERE/'history-parity.txt').read_bytes())
    names=('PLAN.md','CAPTURE.md','build.py','capture.rs','capture_test.rs','history.py','history.sh',
           'speed.py','screen.json','fixed.json','selection.json','confirm.json','verdict.json',
           'pilot.py','pilot.json','compare.json','keys.json','answers.json','sample.json','outcomes.json',
           'masks.json','deeper.py','deeper.json','rooks.py','rooks.json','solve.py','promotion.py','history-parity.txt','delay.py','replay.py',
           'stages.py','run.py','recount.py','source.mjs','freeze.py','splits.py')
    files=sorted(names)
    files+=['../races/replay.mjs','../races/tactics.mjs','../races/study.py',
            '../rootcost/series.json','../rootcost/cumulative.json','../rootcost/screen.json',
            '../rootcost/verified.json','../rootcost/all-external.json','../rootcost/delay.py',
            '../rookrace/parity.sh','../firstpass/screen.json','../firstpass/instrument.py',
            '../firstpass/tests.json','../levers/match.py','../escapes/archive.py',
            '../../scripts/gauntlet.py','../../../assets/chess.mjs']
    return dict(engines=hashes,wasm=digest(trial/'wasmcheck/wasm/gma_engine_bg.wasm'),
                prior=digest(old/'series.json'),book=digest(HERE.parent/'rookrace/development.pgn'),
                rule=digest(HERE/'capture.rs'),instrumented=digest(work/'instrumented.py'),
                sources={k:digest(HERE/k) for k in files})


if __name__=='__main__':
    screen=freeze(*map(Path,sys.argv[1:]))
    with (HERE/'lock.json').open('x') as file:
        print(json.dumps(screen,indent=2),file=file)
    with (HERE/'MATCH.md').open('x') as file:
        print(f"""# Capture history matches

The [game schedule](CAPTURE.md) follows the [development checks](compare.json).
Only capture ordering changes. The two speed shortcuts are absent.

| SHA-256 input | Digest |
| --- | --- |
| [Frozen manifest](lock.json) | {digest(HERE/'lock.json')} |
| Crownforge native | {screen['engines'][1]} |
| Firstpass parent | {screen['engines'][3]} |
| Capture history | {screen['rule']} |
| Stockfish 19 native | {screen['engines'][2]} |
| [Synthetic opening book](../rookrace/development.pgn) | {screen['book']} |
| [Earlier record](../rootcost/series.json) | {screen['prior']} |

Play 24 games with colors reversed at offsets 184 through 195 inclusive
after 16 plies. Run a single pair at a time on CPU 6, one search thread
each, with 150 ms requested per move. Use native Stockfish 19 with
Skill Level 20, UCI_LimitStrength false, nn-1a298aa575a0.nnue and
pondering off. Enable stage logging for Crownforge. Preserve all games
and timing failures. Zero depth or nodes fails reliability. Recheck
every such Crownforge turn at the four [fixed budgets](delay.py).
Next play the same build against firstpass at offsets 196 through 215,
both colors, 24,000 nodes per move each, two workers. Never interrupt
a schedule on account of a win or loss. Independently replay both
PGNs. These games cannot establish a rating
or superiority and cannot authorize promotion or deployment.""",file=file)
