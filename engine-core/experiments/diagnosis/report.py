"""Summarize results from checked records. Relative scores always favor Crownforge when positive."""
from statistics import median
from collections import Counter
from start import here, require, digest
import chess,json


def read(name):
    return json.loads((here/(name+'.json')).read_text())


def rows(name):
    return list(map(json.loads,(here/(name+'.jsonl')).read_text().splitlines()))


def trajectory(games):
    summary={}
    for t in range(0,33,4):
        pos=[(g,r) for g in games for r in g['checks'] if r['fullmove']==t]
        if not pos:continue
        vals=[c['cp'] for g,c in pos]
        mat=[]
        for g,c in pos:
            b=chess.Board(c['fen'])
            require(b.turn==chess.WHITE and b.ply()==2*t)
            mat.append(sum(v*(len(b.pieces(k,g['white']))-len(b.pieces(k,not g['white'])))
                           for k,v in enumerate([1,3,3,5,9],1)))
        summary[t]=dict(games=len(pos),median_cp=median(vals),worst_cp=min(vals),best_cp=max(vals),
                        down_100=sum(x<=-100 for x in vals),material_at_least_equal=sum(x>=0 for x in mat))
    return summary


def disagreement():
    result={}
    records=rows('compare')
    require(len(records)==24)
    for t in range(8,25,4):
        points=[r for g in records for r in g['checks'] if r['after']==t]
        require(len(points)==24)
        ours=[x['us']['score'] for x in points]
        theirs=[x['reference']['score'] for x in points]
        result[t]=dict(ours=median(ours),reference=median(theirs),
                       median_difference=median(x-y for x,y in zip(ours,theirs)),
                       reference_down_100=sum(y<=-100 for y in theirs),
                       ours_at_least_minus_50_while_down_100=sum(x>=-50 and y<=-100 for x,y in zip(ours,theirs)),
                       same_choice=sum(x['us']['move']==x['reference']['move'] for x in points))
    return result


def delta(values):
    return dict(better=sum(v>0 for v in values),same_score=values.count(0),worse=sum(v<0 for v in values),
                median_delta=median(values),total_delta=sum(values))


def horizons():
    data=rows('horizon')
    require(len(data)==24)
    out={}
    for index,scale in enumerate([1,4,10]):
        subset=[c['rows'][index] for c in data]
        require(all(t['multiplier']==scale for t in subset))
        scores={key:median(t[key] for t in subset) for key in
                ('depth','expected','reference_root','reference_end','overestimate','leaf_delta','line_delta','opportunity_cost')}
        scores.update(delta([t['reference_root']-c['rows'][0]['reference_root'] for t,c in zip(subset,data)]))
        scores.update(over_100=sum(t['overestimate']>=100 for t in subset),
                      same_move=sum(t['move']==c['rows'][0]['move'] for t,c in zip(subset,data)),
                      matches_reference=sum(t['move']==c['reference'] for t,c in zip(subset,data)))
        out[scale]=scores
    out['unchanged']=[dict(round=r['round'],side=r['side'],move=r['rows'][0]['move'],reference=r['reference'])
                      for r in data if len({t['move'] for t in r['rows']})==1]
    return out


def switches(name):
    data=rows(name)
    fresh=name=='fresh'
    require(len(data)==(36 if fresh else 24))
    if fresh:require([c['index'] for c in data]==list(range(64,100)))
    out={}
    for mode in data[0]['picks']:
        changes=[];depths=[];equal=0
        for r in data:
            get=lambda k:r['picks'][k]['move'] if fresh else r['picks'][k][0]
            source=r['forced' if fresh else 'scores']
            a,b=get(mode),get('release')
            changes.append(source[a]['score']-source[b]['score'])
            depths.append(r['picks'][mode]['depth'] if fresh else r['picks'][mode][1])
            equal+=int(a==b)
        out[mode]=dict(**delta(changes),unchanged=equal,median_depth=median(depths))
    return out


def sample(names):
    games=[]
    plies=0
    for tag in names:
        raw=rows(tag)
        if tag=='start':
            data=[r['game'] for r in raw]
            details=read('standard')
            plies+=sum(len(r['search']) for r in data)
        else:
            data=[g for p in raw[1:-1] for g in p['games']]
            details=read(tag)[tag]
            replay=read(tag+'-replay')[tag]
            require(replay['games']==len(data) and all(replay[k]==details[k] for k in ['wins','losses','draws']))
            plies+=replay['plies']
        require(details['log_sha256']==digest(here/(tag+'.jsonl')))
        require(details['pgn_sha256']==digest(here/(tag+'.pgn')))
        games.extend(data)
    clocks=[]
    for player in [0,1]:
        time=[t for g in games for t in g['elapsed_ms'][player]]
        search=[m for g in games for m in g['search'][g['white']^player::2]]
        require(len(search)==len(time))
        clocks.append(dict(moves=len(time),median_ms=round(median(time),3),max_ms=max(time),
            median_nodes=median(m[0] for m in search),median_depth=median(m[1] for m in search),
            zero_depth=sum(m[1]==0 for m in search)))
    return dict(games=len(games),plies=plies,wins=sum(g['score']==1 for g in games),
                draws=sum(g['score']==0.5 for g in games),losses=sum(g['score']==0 for g in games),
                endings=Counter(g['termination'] for g in games),clocks=clocks)


def report():
    tests=rows('controls')
    require(len(tests)==16)
    trajectory_data={'prior':trajectory(rows('trace')),'start':trajectory(rows('standard-trace'))}
    matches={'start':sample(['start'])}
    for ms in [150,1000]:
        trajectory_data[ms]=trajectory([r for r in tests if r['ms']==ms])
        matches[ms]=sample([f'clock-{i}-{ms}' for i in range(4)])
    for tag in ['speed-parent','speed-external','speed-longer']:
        matches[tag]=sample([tag])
    require(sum(t['games'] for t in matches.values())==74)
    require(read('verified')['games']==40)
    require(sum(t['games'] for t in read('chances'))==42)
    require(sum(t['turns'] for t in read('chances'))==2230)
    roots=[c for group in read('endings').values() for c in group]
    require(all(r['wdl'] in (-2,None) for r in roots))
    require(sorted(t['fen'] for t in read('mates')['trees'])==sorted(r['fen'] for r in roots if r['wdl'] is None))
    a,b,c=[read(tag+'-bank') for tag in ['direct','reference','speed']]
    require(a['bank']==b['bank']==c['bank'] and a['hits']==c['hits'])
    bank=dict(positions=a['positions'],crownforge=a['correct'],stockfish=b['correct'],
              only_crownforge=len(set(a['hits'])-set(b['hits'])),only_stockfish=len(set(b['hits'])-set(a['hits'])))
    return dict(matches=matches,trajectories=trajectory_data,assessment=disagreement(),
                selected_losses=horizons(),selected_switches=switches('ablate'),
                fresh_switches=switches('fresh'),tactical_answers=bank)
if __name__=='__main__':
    print(json.dumps(report(),indent=2))
