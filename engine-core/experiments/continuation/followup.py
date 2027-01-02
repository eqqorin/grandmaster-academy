"""Validate the additional 64 pairs and keep the two reference builds distinct."""
from math import comb
from pathlib import Path
import json
import sys

from study import BOOK, ROOT, archive, check_match, digest, load, verify


def sign(counts):
    low, _, high = sum(counts[:2]), counts[2], sum(counts[3:])
    n = low+high
    k = min(low, high)
    p = min(1, 2*sum(comb(n,i) for i in range(k+1))/2**n)
    return dict(ahead=high,tied=counts[2],behind=low,non_tied=n,two_sided_p=p)


def write(path, record):
    with path.open('x') as stream:
        print(json.dumps(record,indent=2),file=stream)


def validate(src, dest, engine):
    plan = ROOT/'FOLLOWUP.md'
    if (digest(plan) != 'abe4224ae3f7c05a47a7d05ef9cd6d9b182070a209cf53697330eaa7245b2b04'
            or digest(BOOK) != '3c2be4624c3a2c21da293e524eb452400493ee84afd5f7e109e2b0bfea753e17'):
        raise ValueError('Changed plans or opening book')
    baseline, trial = load(ROOT/'recheck.json')['engines']
    if any(key not in plan.read_text() for key in [baseline,trial,digest(engine)]):
        raise ValueError('Build mismatch')
    data = {}
    for tag, adversary, start, pairs, nodes, ms in [
            ('return-external',digest(engine),32,16,None,150),
            ('return-default',baseline,48,48,12000,None)]:
        log = src/(tag+'.jsonl')
        pgn = src/(tag+'.pgn')
        if not pgn.exists():
            with pgn.open('x') as stream:
                stream.write(archive(log,BOOK))
        data[tag] = check_match(src,dest,BOOK,tag,[trial,adversary],start,pairs,nodes,ms)
    manifest = dest/'matches.json'
    write(manifest,data)
    f = ROOT.parent
    previous = [f / name / 'matches.json' for name in ('expansion','perspectives','forks')]
    previous.append(f/'forks/longer.json')
    previous += [f/name/'matches.json' for name in ('center','coordination','threats','passers','quiescence')]
    books = [f.parent/'book/balanced8.pgn']
    books += [f / name / 'development.pgn' for name in ('expansion','forks','threats','quiescence')]
    local = verify(engine,previous+[manifest],books)
    initial = load(ROOT/'verified.json')
    old = load(f/'quiescence/through-horizon.json')
    if (local['matches'][:-1] != old['matches'] or local['sha256'] != old['sha256']
            or local['sha256'] == initial['sha256'] or local['reference'] != initial['reference']
            or local['games'] != old['games']+32 or initial['games'] != 16):
        raise ValueError('Unexpected historical match record')
    write(dest/'original-host.json',local)
    if len({m['pgn_sha256'] for d in (local, initial) for m in d['matches']}) != len(local['matches'])+1:
        raise ValueError('Repeated PGN')
    first = load(ROOT/'matches.json')
    plans = [first['context-external'],first['context-default'],data['return-external'],data['return-default']]
    if (any(m['book'] != digest(BOOK) for m in plans)
            or [i for m in plans for i in range(m['offset'],m['offset']+m['opening_pairs'])] != list(range(96))):
        raise ValueError('Missing or repeated opening')
    totals = {key:initial[key]+local[key] for key in ['games','wins','draws','losses']}
    counts = dict(previous=digest(f/'quiescence/through-horizon.json'),first=digest(ROOT/'verified.json'),
                  original_host=digest(dest/'original-host.json'),archives=totals,
                  reference_builds=[initial['sha256'],local['sha256']],
                  default_first=sign(plans[1]['pair_histogram']),default_followup=sign(plans[3]['pair_histogram']))
    write(dest/'summary.json',counts)
    print(counts)


if __name__ == '__main__':
    validate(*map(Path,sys.argv[1:]))
