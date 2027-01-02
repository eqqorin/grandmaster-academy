"""Validate and summarize the diagnostics without running another game."""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
from statistics import median
import sys

import chess

ROOT = Path(__file__).resolve().parent


def check(ok, why):
    if not ok:
        raise ValueError(why)


def summarize(directory):
    def read(name):
        return json.loads((directory / (name + '.json')).read_text())

    regular, deeper, promotion = map(read, ('regular', 'regular-deeper', 'promotions'))
    cases, round52 = map(read, ('decisions','round52'))
    engines = regular['engines']
    check(len(set(engines)) == 2 and deeper['engines'] == cases['engines'] == promotion['engines'] == engines
          and round52['hashes'] == engines + [cases['teacher']], 'Wrong engine identity')
    check(cases['teacher'] == json.loads((ROOT.parent/'threats/verified.json').read_text())['sha256'],
          'Unexpected reference')
    check(regular['puzzles'] == deeper['puzzles'] == sha256((ROOT.parents[2]/'assets/problems.json').read_bytes()).hexdigest(),
          'Ordinary puzzle collection changed')
    ordinary = []
    for report, n in [(regular, 10000), (deeper, 20000)]:
        changes = report['changes']
        check(report['nodes'] == n and report['checks'] == 1279, 'Wrong node count or suite')
        check(len({r['fen'] for r in changes}) == len(changes), 'Duplicate ordinary change')
        gains = sum(r['answer'] == r['chosen'][1] for r in changes)
        losses = sum(r['answer'] == r['chosen'][0] for r in changes)
        check(gains+losses == len(changes) and report['scores'][1]-report['scores'][0] == gains-losses,
              'Inconsistent ordinary deltas')
        ordinary.append(dict(limit=n, scores=report['scores'], gains=gains, losses=losses))
    check(promotion['sample']=='e52f88b0f35f9dd743b2af4d93c0c0a4ff59b4b9000f14b3b591f0169bc597a5',
          'Unexpected sample')
    composed=[]
    for run, n in zip(promotion['trials'], (500,4000), strict=True):
        groups = run['groups']
        check(run['nodes'] == n and set(groups) == {k+str(g) for k in "nbr" for g in range(3)}
              and all(sum(v)==256 for v in groups.values()), 'Invalid sample groups')
        check(list(map(sum,zip(*groups.values()))) == run['totals'], 'Bad totals')
        neither, lost, gained, both = run['totals']
        flips=Counter()
        for c in run['changes']:
            b=chess.Board(c['fen'])
            a, t = c['searches']
            check(all(b.is_legal(chess.Move.from_uci(r['move'])) and 0 < r['used'] <= n for r in (a,t))
                  and a['move'] != t['move'] and c['key'] in [a['move'],t['move']], 'Invalid key change')
            flips[c['key']==t['move']] += 1
        check((flips[False], flips[True]) == (lost,gained), 'Inconsistent sample changes')
        composed.append(dict(limit=n,scores=[both+lost,both+gained],gains=gained,losses=lost))
    deltas=[]
    positions=[]
    reference_matches=[0,0]
    unique=0
    selected=json.loads((ROOT/'selection.json').read_text())['cases']
    check(len(selected) == len(cases['cases']) == 121,'Missing decisions')
    for row, case in zip(selected,cases['cases'],strict=True):
        check(row==case['position'], 'Different selection')
        b=chess.Board(row['fen'])
        choices=[q['move'] for q in case['searches']]
        check(set(choices)==set(case['forced']) and len(choices)==2, 'Missing forced evaluation')
        check(all(b.is_legal(chess.Move.from_uci(q['move'])) and 0<q['used']<=40000 for q in case['searches']),
              'Illegal choice or invalid budget')
        for i, move in enumerate(choices):
            reference_matches[i] += move==case['reference']['move']
            check(case['forced'][move]['move']==move, 'Incorrect forced move')
        unique += choices[0]!=choices[1]
        cp=[case['forced'][m]['cp'] for m in choices]
        check(cp[1]-cp[0]==case['difference'],'Invalid comparison')
        deltas.append(cp[1]-cp[0])
        if deltas[-1]:
            positions.append(dict(round=row['round'],source=row['name'],ply=row['ply'],
                                  moves=[b.san(chess.Move.from_uci(m)) for m in choices],cp=cp,delta=deltas[-1]))
    positions.sort(key=lambda row:row['delta'])
    check([r['ply'] for r in round52['rows']]==[40,41,49,50,52,54,56,58,60,62,64,66,68],
          'Wrong round 52 positions')
    archive=dict(total=len(deltas), different=unique, agreements=reference_matches,
                 better=sum(d>0 for d in deltas), worse=sum(d<0 for d in deltas),
                 tied=deltas.count(0), median=median(deltas), sum_cp=sum(deltas),
                 clipped_100_cp_sum=sum(max(-100,min(100,d)) for d in deltas),
                 changes=positions)
    return dict(ordinary=ordinary,promotion=composed,archive=archive)


if __name__=='__main__':
    print(json.dumps(summarize(Path(sys.argv[1])),indent=2))
