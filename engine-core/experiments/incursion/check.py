"""Check cross-report links, unchanged training scope and all paired results."""
from collections import Counter
import json
from pathlib import Path

from match import digest, load, ROOT, BOOK, MATCHES

BASE = Path(__file__).resolve().parent


def require(ok):
    if not ok:
        raise ValueError('Inconsistent reports')


def main():
    test = load(BASE/'screen.json')
    default,candidate,ref = test['engines']
    require(test['source']==digest(ROOT/'scouts/pattern.json') and
            test['plan']==digest(BASE/'PLAN.md') and test['verified']==156)
    pattern = load(ROOT/'scouts/pattern.json')
    planned = {r['fen']:r['static_cp'] for q in pattern['records'] for r in q['rows']}
    counts = Counter()
    for row in test['rows']:
        require(row['base']==planned.pop(row['fen']) and row['adjusted']-row['base'] in (-48,0))
        a,b = row['searches']
        require(a['requested']==b['requested']==120000 and max(a['used'],b['used'])<=120000)
        if a['choice']==b['choice']:
            require(not row['forced'])
            counts['unchanged']+=1
        else:
            f,g = row['forced']
            require(f['choice']==a['choice'] and g['choice']==b['choice'] and
                    f['requested']==g['requested']==600000)
            counts['better' if g['score']>f['score'] else 'worse' if g['score']<f['score'] else 'same_score']+=1
    require(not planned and counts==test['decisions'])
    extra = load(BASE/'rook.json')
    require(extra['trial']==candidate and extra['engine']==ref and
            extra['previous']==digest(ROOT/'scouts/bishop.json'))
    options = load(BASE/'options.json')
    require(options['cache']==digest(ROOT/'continuation/choices.json') and options['reference']==ref)
    flips = {}
    for budget in (10000,20000):
        report=load(BASE/f'test-{budget}.json')
        gains = losses = 0
        for r in report['changes']:
            entry = options['positions'][r['id']]
            require(entry['fen']==r['fen'] and entry['answer']==r['answer'] and
                    entry['tests'][str(budget)]==r['chosen'])
            a,b = [entry['forced'][name] for name in r['chosen']]
            require(a['requested']==b['requested']==900000 and
                    b['score']-a['score']==entry['swing'][str(budget)])
            gains+=int(r['chosen'][1]==r['answer'])
            losses+=int(r['chosen'][0]==r['answer'])
        require(report['scores'][1]-report['scores'][0]==gains-losses)
        flips[budget]=[gains,losses]
    matches = load(BASE/'matches.json')
    audit = load(BASE/'replay.json')
    summary = load(BASE/'summary.json')
    prior = load(ROOT/'scouts/summary.json')
    proof = load(BASE/'verified.json')
    require(summary['current']==digest(BASE/'matches.json') and
            summary['prior']==digest(ROOT/'scouts/summary.json') and
            summary['plan']==digest(BASE/'MATCH.md'))
    require(proof['sha256']==ref and proof['games']==16 and proof['reference']==prior['reference'])
    for k in ('games','wins','draws','losses'):
        require(prior['archive'][k]+proof[k]==summary['archive'][k]==sum(x[k] for x in summary['builds'].values()))
    for name,start,count,nodes,ms in MATCHES:
        m = matches[name]
        a = audit[name]
        require(m['complete'] and m['book']==digest(BOOK) and m['offset']==start and m['opening_pairs']==count)
        require(m['hashes']==[candidate,ref if ms else default] and m['nodes_per_move']==nodes and m['requested_ms']==ms)
        require(a['pgn']==m['pgn_sha256']==digest(BASE/(name+'.pgn')) and
                m['log_sha256']==digest(BASE/(name+'.jsonl')) and a['games']==count*2)
        require(a['totals']==[m['losses'],m['draws'],m['wins']])
    tactics = load(BASE/'tactics.json')
    require(tactics['source']==matches['incursion-external']['pgn_sha256'] and
            tactics['turns']==matches['incursion-external']['turns'][0])
    steps = [s for g in tactics['records'] for s in g['turns']]
    return dict(preflight=counts,flips=flips,turns=tactics['turns'],
                missed=sum(bool(s['win']) for s in steps),avoidable=sum(bool(s['safe']) for s in steps),
                survival=sum(bool(s['tracked']) for g in tactics['records'] for s in g['escapes']),
                archive=summary['archive'],plies=sum(r['plies'] for r in audit.values()))


if __name__=='__main__':
    print(json.dumps(main(),indent=2))
