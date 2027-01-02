"""First-divergence geometry and full-history tests, all from earlier offline games."""
from collections import Counter
from pathlib import Path
import json
import sys
import chess.engine

from keys import require, load, digest, HERE
LIFTS=HERE.parent/'lifts'
sys.path.insert(0,str(LIFTS))
from branches import positions, validate, check, search, configure


def targets(b, side):
    result=set()
    relative=(0,1,3,3,5,9,100)
    for sq in chess.scan_forward(b.occupied_co[side] & ~(b.pawns|b.kings)):
        opp=b.attackers(not side,sq)
        if not opp:
            continue
        if not b.is_attacked_by(side,sq) or any(
            relative[b.piece_type_at(src)]<relative[b.piece_type_at(sq)] for src in opp
        ):
            result.add(sq)
    return result


def saving(b):
    threatened=targets(b,b.turn)
    options=[]
    for move in list(b.legal_moves):
        if move.from_square not in threatened or b.is_capture(move):
            continue
        b.push(move)
        if not b.is_attacked_by(b.turn,move.to_square):
            options.append(move.uci())
        b.pop()
    return threatened, sorted(options)


def review():
    source=load(LIFTS/'branches.json')
    require(validate(source)==load(LIFTS/'gaps.json'))
    counts=Counter()
    found=[]
    for ix,((b,record),row) in enumerate(zip(positions(),source['rows'],strict=True)):
        require(record==row['pair'])
        threatened,options=saving(b)
        counts['pairs']+=1
        counts['at_risk']+=int(bool(threatened))
        if not options:
            continue
        a=record['Crownforge'] in options
        r=record['Stockfish'] in options
        counts['available']+=1
        counts['both' if a and r else 'trial' if a else 'reference' if r else 'neither']+=1
        found.append(dict(index=ix,options=options,trial=record['Crownforge'],
                          reference=record['Stockfish'],gap=row['gap']))
    return dict(source=digest(LIFTS/'branches.json'),counts=dict(counts),cases=found)


def cases():
    ref=load(LIFTS/'branches.json')
    for ix,(b,record) in enumerate(positions()):
        if ix in (56,132):
            require(record==ref['rows'][ix]['pair'])
            yield ix,b,ref['rows'][ix]['review']


def probe(binary):
    results=[]
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve()),timeout=120) as engine:
        configure(engine)
        for ix,b,row in cases():
            _,options=saving(b)
            values=[search(engine,b,n) for n in (150000,600000,2400000)]
            for item in values:
                check(b,item,item['requested'])
                require(item['used']<=item['requested'])
            results.append(dict(index=ix,fen=b.fen(),options=options,probes=values))
    return dict(engine=digest(binary),results=results)


if __name__=='__main__':
    result=review() if sys.argv[1:]==['--review'] else probe(Path(sys.argv[1]))
    print(json.dumps(result,indent=2))
