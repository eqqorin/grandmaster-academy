"""Rebuild the screened set and verify every flagged position against the games."""
import json
from pathlib import Path
from review import decisions, source, digest

here = Path(__file__).resolve().parent


def read(name):
    return json.loads((here/name).read_text())


def check(board, line, budget):
    if line['requested'] != budget or line['used'] < 1 or not line['depth']:
        raise ValueError('Budget or depth')
    board.parse_san(line['choice'])
    child = board.copy()
    moves = [t.rsplit('...',1)[-1] for t in line['pv'].split() if not t.endswith('.')]
    if moves[0] != line['choice']:
        raise ValueError('First move')
    legal = [child.push_san(token) for token in moves]
    if board.variation_san(legal) != line['pv']:
        raise ValueError('Principal variation')


def verify():
    inputs = read('screen.json')
    audit = read('review.json')
    retries = read('responses.json')
    meta = json.loads((source/'matches.json').read_text())['approach-external']
    control, trial, ref = inputs['engines']
    if audit['inputs'] != [meta['pgn_sha256'],meta['log_sha256'],*meta['hashes'],control]:
        raise ValueError('Audit source')
    if retries['inputs'] != [digest(here/'review.json'),trial] or ref!=meta['hashes'][1]:
        raise ValueError('Wrong player')
    counts, trials = [], []
    for budget in (10000,20000):
        outcome = read(f'retest-{budget}.json')
        if (outcome['engines'] != [control,trial] or outcome['checks'] != 1279 or
                outcome['nodes'] != budget or outcome['puzzles'] != digest(Path('assets/problems.json'))):
            raise ValueError('Benchmark')
        gains = sum(x['answer'] == x['chosen'][1] for x in outcome['changes'])
        losses = sum(x['answer'] == x['chosen'][0] for x in outcome['changes'])
        if (gains+losses != len(outcome['changes']) or
                outcome['scores'][0]+gains-losses != outcome['scores'][1]):
            raise ValueError('Delta')
        counts.append(dict(nodes=budget,correct=outcome['scores'],gained=gains,lost=losses))
    seen = set()
    n = 0
    for item,(rnd,color,game) in zip(audit['games'],decisions(),strict=True):
        if (rnd,color) != (item['round'],item['color']) or (rnd,color) in seen:
            raise ValueError('Coverage')
        seen.add((rnd,color))
        options = []
        for i,(row,(board,move,(nodes,depth))) in enumerate(zip(item['screen'],game,strict=True)):
            n += 1
            if (board.ply()+1,move,nodes,depth) != (row['ply'],row['played'],row['nodes'],row['depth']):
                raise ValueError('Wrong decision')
            free, played = row['free'],row['restricted']
            for line in (free,played):
                check(board,line,48000)
            if played['choice'] != move or row['gap'] != free['score']-played['score']:
                raise ValueError('Screen score')
            if free['score']>=-150 and row['gap']>=50 and move!=free['choice']:
                options.append((row['gap'],-i))
        detail = item['review']
        if not options:
            if detail is not None:
                raise ValueError('Unexpected review')
            continue
        i = -max(options)[1]
        board,move,(nodes,_) = game[i]
        a,b = detail['restricted']
        for line in (a,b):
            check(board,line,480000)
        if (detail['fen']!=board.fen() or detail['ply']!=board.ply()+1 or a['choice']!=move
                or b['choice']!=item['screen'][i]['free']['choice'] or detail['gap']!=b['score']-a['score']):
            raise ValueError('Review score')
        extra = retries['flags'][len(trials)]
        original = [x['choice'] for x in detail['trial']]
        if (rnd,color,board.ply()+1,move,b['choice'],detail['gap'],original,detail['default']['choice']) != (
                extra['round'],extra['color'],extra['ply'],extra['played'],extra['alternative'],
                extra['gap'],extra['original'],extra['control']):
            raise ValueError('Changed trial')
        check(board,detail['default'],nodes)
        for f,x,y in zip((1,4,16),detail['trial'],extra['shelter'],strict=True):
            check(board,x,nodes*f)
            check(board,y,nodes*f)
        trials.append(extra)
    if len(seen)!=16 or len(trials)!=len(retries['flags']):
        raise ValueError('Incomplete review')
    supported = [t for t in trials if t['gap']>0]
    results = []
    for i,f in enumerate((1,4,16)):
        results.append(dict(factor=f,original=sum(t['alternative']==t['original'][i] for t in supported),
                            shelter=sum(t['alternative']==t['shelter'][i]['choice'] for t in supported)))
    return dict(games=len(seen),turns=n,flags=len(trials),positive=len(supported),
                control=sum(t['control']==t['alternative'] for t in supported),
                matches=results,benchmarks=counts)


if __name__ == '__main__':
    print(json.dumps(verify(),indent=2))
