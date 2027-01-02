"""Check links between independently generated artifacts without rerunning searches."""
from pathlib import Path
from hashlib import sha256
import json
import chess
import chess.pgn

HERE = Path(__file__).resolve().parent


def read(path):
    return json.loads((HERE/path).read_text())


def digest(path):
    return sha256((HERE/path).read_bytes()).hexdigest()


def check(condition):
    if not condition:
        raise ValueError('Inconsistent research artifacts')


def direction(values):
    return dict(gain=sum(v>0 for v in values),loss=sum(v<0 for v in values),tie=values.count(0))


def preflight():
    ref = read('../continuation/second/original-host.json')['sha256']
    depth = read('depth.json')
    hashes = depth['engines']
    check(len(set(hashes+[ref]))==3)
    problems = []
    for n in [10000,20000]:
        test = read(f'test-{n}.json')
        check(test['engines']==hashes and test['nodes']==n and test['checks']==1279)
        check(test['puzzles']==digest('../../../assets/problems.json'))
        problems.append(test['scores'])
    d = digest('depth.json')
    cnt = read('counts.json')
    changed = read('choices.json')
    check(cnt['source']==changed['source']==d and changed['reference']==ref)
    indices = [i for i,row in enumerate(depth['rows']) if row['pair'][0]['pv'][0]!=row['pair'][1]['pv'][0]]
    check(len(indices)==depth['changed'] and indices==[r['index'] for r in changed['cases']])
    for r in changed['cases']:
        pos = depth['rows'][r['index']]
        b = chess.Board(pos['fen'])
        check(r['fen']==b.fen() and r['moves']==[b.san(b.parse_uci(k['pv'][0])) for k in pos['pair']])
        check(r['moves']==[t['choice'] for t in r['tests']] and all(t['requested']==800000 for t in r['tests']))
        check(r['diff']==r['tests'][1]['score']-r['tests'][0]['score'])
    cuts = [sum(r[3:]) for r in cnt['counts']]
    check(len(cuts)==depth['positions']==len(depth['rows'])==128)
    check(cnt['triggered']==sum(c>0 for c in cuts))
    check(list(cnt['totals'].values())==[sum(r[i] for r in cnt['counts']) for i in range(7)])
    check(depth['nodes']==[sum(r['pair'][k]['nodes'] for r in depth['rows']) for k in [0,1]])
    focus, line = read('focus.json'), read('bishop.json')
    check(focus['engines']==line['engines']==hashes+[ref])
    check(focus['pgn']==line['source']==digest('../races/race-external.pgn'))
    diffs = []
    with (HERE/'../races/race-external.pgn').open() as f:
        for row in focus['games']:
            game = chess.pgn.read_game(f)
            check(game and not game.errors and game.headers['Round']==row['round'])
            check(game.headers['White' if row['side']=='w' else 'Black'].startswith('gma-engine-'))
            b = game.board()
            queue = []
            for i,m in enumerate(game.mainline_moves(),1):
                if i>16 and b.turn==(row['side']=='w'):
                    queue.append([i,b.san(m),len(b.piece_map())])
                if i==row['selected'][0]:
                    check(b.fen()==row['fen'])
                b.push(m)
            check(queue==[[r[0],r[1],r[5]] for r in row['screen']])
            eligible = [r for r in row['screen'] if r[1]!=r[2] and abs(r[3])<=100 and r[5]>=12]
            check(row['selected']==max(eligible,key=lambda r:r[3]-r[4]))
            a,b = [t['choice'] for t in row['answers']]
            check(all(t['used']<=t['requested']==150000 for t in row['answers']))
            check(all(m==s['choice'] and s['requested']==800000 for m,s in row['forced'].items()))
            if a!=b:
                diffs.append(row['forced'][b]['score']-row['forced'][a]['score'])
        check(chess.pgn.read_game(f) is None)
    case, = [r for r in focus['games'] if r['round']=='5' and r['side']=='w']
    board = chess.Board(case['fen'])
    check(case['selected'][:2]==[37,'Bxh7'])
    for step in line['line']:
        board.push_san(step['after'])
        check(step['fen']==board.fen() and step['white']==[r['score'] if board.turn else -r['score']
                                                          for r in step['analysis']])
    check([r[0]['requested'] for r in line['initial']]==[600000,2400000,8000000])
    return dict(engines=hashes+[ref],problems=problems,cuts=sum(cuts),changes=direction([r['diff'] for r in changed['cases']]),
                turns=sum(len(r['screen']) for r in focus['games']),different=direction(diffs),
                reduced_nodes=depth['nodes'][0]-depth['nodes'][1])


def verify():
    result = preflight()
    hashes = result['engines']
    m = read('matches.json')
    prior = read('../races/audit.json')['archive']
    current = read('verified.json')
    summary = read('summary.json')
    check(summary['plan']==digest('PLAN.md') and summary['current']==digest('matches.json')
          and summary['prior']==digest('../races/audit.json'))
    for k,v in prior.items():
        check(summary['archive'][k]==v+current[k]==sum(r[k] for r in summary['builds'].values()))
    for name,idx,n in [('scout-external',2,16),('scout-default',0,64)]:
        row = m[name]
        replay = read('replay.json')[name]
        check(row['hashes']==[hashes[1],hashes[idx]] and row['complete'])
        check(row['pgn_sha256']==replay['pgn']==digest(name+'.pgn') and row['log_sha256']==digest(name+'.jsonl'))
        check(replay['totals']==[row['losses'],row['draws'],row['wins']] and replay['games']==n)
    t = read('tactics.json')
    check(t['turns']==m['scout-external']['turns'][0] and t['source']==current['matches'][0]['pgn_sha256'])
    steps = [s for r in t['records'] for s in r['turns']]
    result.update(turns_in_match=t['turns'],missed_mates=sum(bool(s['win']) for s in steps),
                  avoidable=sum(bool(s['safe']) for s in steps),
                  defenses=sum(bool(s['tracked']) for r in t['records'] for s in r['escapes']))
    return result


if __name__=='__main__':
    print(json.dumps(verify(),indent=2))
