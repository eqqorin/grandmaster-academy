"""Verify the search screen from its source manifests, diagrams and results."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

import chess

HERE = Path(__file__).resolve().parent


def load(file):
    return json.loads((HERE / file).read_text())


def require(condition):
    if not condition:
        raise ValueError('Unexpected source, position or result')


def check():
    with TemporaryDirectory() as root:
        for label, expected in load('sources.json').items():
            subprocess.run([sys.executable, HERE/'prepare.py', root, label],
                           stdout=subprocess.DEVNULL, check=True)
            path = Path(root)/label/'src/search.rs'
            require(sha256(path.read_bytes()).hexdigest() == expected)
    # Confirm both lines of the failed exact-move regression independently.
    lines = {}
    for start in ('f1g1', 'f6f7'):
        b = chess.Board('7k/8/5K2/8/8/8/8/5Q2 w - - 0 1')
        b.push_uci(start)
        require([m.uci() for m in b.legal_moves] == ['h8h7'])
        b.push_uci('h8h7')
        mates = sorted(b.san(m) for m in b.legal_moves if b.san(m).endswith('#'))
        require(mates)
        lines[start] = mates
    sample, second = load('sample.json'), load('second.json')
    original = load('../repetitions/screen.json')
    require(sample['builds'][::2] == original['engines'][:2])
    require(sample['positions'] == second['positions'])
    require(sample['source'] == second['source'] ==
            sha256((HERE.parent/'repetitions/visit-external.pgn').read_bytes()).hexdigest())
    require(len(sample['diagnostic']) == len(second['diagnostic']) == 2)
    for a,b in zip(sample['diagnostic'], second['diagnostic'], strict=True):
        for field in ('round','ply','fen','played'):
            require(a[field] == b[field])
        require(a['answers'].keys() == b['answers'].keys())
        for n, results in a['answers'].items():
            require(len(results) == 4 and len(b['answers'][n]) == 1)
            for row in results + b['answers'][n]:
                require(row['requested'] == int(n) and 0 < row['used'] <= int(n))
                board = chess.Board(a['fen'])
                require(board.is_legal(board.parse_san(row['choice'])))
    control, alone, parent, both = sample['builds']
    reply, = second['builds']
    first = sample['diagnostic'][1]['answers']['222272']
    later = second['diagnostic'][1]['answers']['222272'][0]
    require((first[2]['choice'], first[2]['score']) == ('Bc1', -1578))
    require(all(r['choice'] == 'Kxg6' and r['score'] == -4996 for r in (first[1],first[3],later)))
    order = (HERE/'ordering.txt').read_text()
    cut = (HERE/'pruning.txt').read_text()
    require('KG7 d=6 i=14 trim=false best=1578 a=1578 b=1603' in order)
    require('reduction=2 next=5' in order and 'F 2 3 -1579/-1578 n=55767' in cut)
    require('RFP estimate=Some(-1215)' in cut)
    totals = {}
    for label, hashes in [('alone',[control,alone]),('guard',[parent,both]),('reply',[control,reply])]:
        totals[label] = {}
        for n in (10000,20000):
            result = load(f'{label}-{n}.json')
            require(result['nodes'] == n and result['checks'] == 1279 and result['engines'] == hashes)
            require(result['puzzles'] == sha256((HERE.parents[2]/'assets/problems.json').read_bytes()).hexdigest())
            old, new = result['scores']
            improved = sum(row['chosen'][1] == row['answer'] for row in result['changes'])
            lost = sum(row['chosen'][0] == row['answer'] for row in result['changes'])
            require(new - old == improved - lost and improved + lost == len(result['changes']))
            totals[label][n] = dict(scores=[old,new], gains=improved, losses=lost)
    return dict(mates=lines, opportunities=len(sample['positions']),
                trial_turns=sum(p['trial_turn'] for p in sample['positions']), benchmarks=totals)


if __name__ == '__main__':
    print(json.dumps(check(), indent=2))
