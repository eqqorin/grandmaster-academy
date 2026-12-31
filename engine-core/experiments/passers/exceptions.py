"""Evaluate a disjoint sample where the promotion key draws and another move wins."""
from collections import Counter
from contextlib import ExitStack
from hashlib import sha256
from heapq import nsmallest
import json
from pathlib import Path
import sys

import chess.engine
import chess.syzygy
from score import ROOT, KEYS, configure, digest, diagram, proof
from tablecheck import mirror, compare


def select(directory, manifest):
    original = list(map(bytes, json.loads((directory / 'keys.json').read_text())))
    if sha256(b''.join(original)).hexdigest() != KEYS:
        raise ValueError('Wrong exclusion sample')
    excluded = set(original) | {mirror(r) for r in original}
    cases = []
    for item in manifest['files']:
        raw, values = [(directory / f"{item['kind']}.{ext}").read_bytes() for ext in ('bin', 'wdl')]
        if [sha256(buf).hexdigest() for buf in (raw, values)] != [item['diagrams'], item['outcomes']]:
            raise ValueError('Changed source')
        for i in range(len(values)//5):
            if values[5*i+1:5*i+3] == b'\x04\x02':
                row = raw[8*i:8*i+8]
                if row not in excluded and row < mirror(row):
                    cases.append((sha256(b'passer-draw-1' + row).digest(), row, values[5*i:5*i+5]))
    if len(cases) < 1024:
        raise ValueError('Insufficient cases')
    return [(r, label) for _, r, label in nsmallest(1024, cases)]


def assess(directory, nodes):
    inputs = select(directory, json.loads((ROOT/'tablecheck.json').read_text()))
    paths = [directory / f'{tag}-uci' for tag in ('clean', 'trial')]
    hashes = [digest(p) for p in paths]
    if hashes != json.loads((ROOT / 'promotions.json').read_text())['engines']:
        raise ValueError('Changed builds')
    scores = [Counter(), Counter()]
    choices = [Counter(), Counter()]
    pairs, groups, examples = Counter(), Counter(), []
    signature = sha256()
    with ExitStack() as stack:
        tb = stack.enter_context(chess.syzygy.open_tablebase(str(directory / 'syzygy')))
        players = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(
            str(p.resolve()), timeout=90)) for p in paths]
        for p in players:
            configure(p)
        for row, label in inputs:
            board, key = diagram(row)
            fen, moves = compare(tb, row, label)
            groups[' nbr'[row[0]]] += 1
            answers = [proof(e, board, nodes) for e in players]
            outcome = [moves[rec['move']] for rec in answers]
            for i, answer in enumerate(answers):
                scores[i][outcome[i]] += 1
                choices[i]['key' if answer['move'] == key.uci() else 'other'] += 1
            signature.update(json.dumps([fen, answers, outcome], sort_keys=True).encode())
            pairs[f'{outcome[0]} to {outcome[1]}'] += 1
            if outcome[0] != outcome[1] or len(examples) < 3:
                examples.append(dict(fen=fen, key=key.uci(), searches=answers, wdl=moves))
    return dict(engines=hashes, nodes=nodes, sample=sha256(b''.join(r for r, _ in inputs)).hexdigest(),
                groups=groups, scores=scores, choices=choices, transitions=pairs,
                signature=signature.hexdigest(), examples=examples)


if __name__ == '__main__':
    print(json.dumps(assess(Path(sys.argv[1]), 4000), indent=2))
