"""Re-evaluate complete histories for all 78 previously identified incursions."""
from collections import Counter
from contextlib import ExitStack
import json
from pathlib import Path
import subprocess
import sys

import chess.engine
import chess.pgn

S = Path('engine-core/experiments/scouts').resolve()
sys.path.insert(0,str(S))
from pattern import exposed
from opening import SOURCE
from focus import configure,digest,search


def sample():
    record = json.loads((S/'pattern.json').read_text())
    result, discovery = [], None
    for (folder, stem), row in zip(SOURCE,record['records'],strict=True):
        archive = S.parent/folder/(stem+'-external.pgn')
        if digest(archive)!=row['pgn']:
            raise ValueError(archive)
        selected = {(r['round'],r['white'],r['ply']):r for r in row['rows']}
        with archive.open() as f:
            while game:=chess.pgn.read_game(f):
                b = game.board()
                for i,m in enumerate(game.mainline_moves(),1):
                    k = game.headers['Round'],b.turn,i
                    side = 'White' if b.turn else 'Black'
                    if game.headers[side].startswith('gma-engine-'):
                        if stem=='race' and k==('5',True,37):
                            discovery = b.copy()
                        if k in selected:
                            item = selected.pop(k)
                            if item['fen']!=b.fen() or not exposed(b):
                                raise ValueError('History or trigger')
                            result.append((stem,k,b.copy(),item['static_cp']))
                    b.push(m)
        if selected:
            raise ValueError('Missing history')
    if len(result)!=78 or not discovery or len({b.fen() for _,_,b,_ in result})!=78:
        raise ValueError('Sample')
    return result, discovery


def test(d,control,reference):
    paths = [control,d/'trial-uci',reference]
    hashes = list(map(digest,paths))
    orig = json.loads((S/'check.json').read_text())['engines']
    if hashes[0]!=orig[0] or hashes[-1]!=orig[-1] or len(set(hashes))!=3:
        raise ValueError('Unknown binary')
    rows, discovery = sample()
    probe = d/'trial/target/release/eval_probe'
    queries, target = [], []
    for _,_,b,static in rows:
        other = b.copy()
        other.turn = not b.turn
        delta = 48*(int(exposed(other))-1)
        queries.append(b.fen())
        target.append([static+delta,0])
        queries.append(b.mirror().fen())
        target.append([static+delta,0])
    report = subprocess.run([probe],text=True,capture_output=True,check=True,
                            input=''.join(q+'\n' for q in queries))
    actual = [list(map(int,r.split())) for r in report.stdout.splitlines()]
    if target!=actual:
        raise ValueError('Score or reflection mismatch')
    results = []
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=90))
                   for p in paths]
        for p in engines[:2]:
            configure(p)
        if configure(engines[2],True)!=json.loads((S/'verified.json').read_text())['reference']:
            raise ValueError('Opponent')
        study = [[search(p,discovery,n) for p in engines[:2]] for n in (150000,600000,2400000)]
        print('example', [[r['choice'] for r in row] for row in study],file=sys.stderr,flush=True)
        decisions = Counter()
        for i,(stem,k,b,static) in enumerate(rows):
            moves = [search(p,b,120000) for p in engines[:2]]
            if any(not 0<r['used']<=120000 for r in moves):
                raise ValueError('Nodes')
            changed = moves[0]['choice']!=moves[1]['choice']
            forced = [search(engines[2],b,600000,r['choice']) for r in moves] if changed else []
            if changed:
                delta = forced[1]['score']-forced[0]['score']
                decisions['better' if delta>0 else 'worse' if delta<0 else 'same_score']+=1
                print(i,stem,k,[r['choice'] for r in moves],delta,file=sys.stderr,flush=True)
            else:
                decisions['unchanged']+=1
            results.append(dict(source=stem,key=k,fen=b.fen(),base=static,adjusted=actual[2*i][0],
                                searches=moves,forced=forced))
    return dict(source=digest(S/'pattern.json'),plan=digest(d/'research/PLAN.md'),engines=hashes,
                probe=digest(probe),verified=len(queries),discovery=study,decisions=decisions,rows=results)


if __name__=='__main__':
    print(json.dumps(test(*map(Path,sys.argv[1:])),indent=2))
