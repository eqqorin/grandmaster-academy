"""Assess all ordinary puzzle changes repeated at both budgets, including regressions."""
from pathlib import Path
import json
import sys

import chess.engine
from score import ROOT, configure, digest, proof


def assess(folder, reference):
    previous=json.loads((ROOT.parent/'threats/verified.json').read_text())
    if digest(reference)!=previous['sha256']:
        raise ValueError("Original full-strength reference required")
    tables=[json.loads((folder/n).read_text()) for n in ('regular.json','regular-deeper.json')]
    if tables[0]['engines']!=tables[1]['engines'] or [d['nodes'] for d in tables]!=[10000,20000]:
        raise ValueError("Different budgets or binaries")
    changes=[]
    with chess.engine.SimpleEngine.popen_uci(str(reference.resolve()),timeout=90) as engine:
        if configure(engine, True)!=previous['reference']:
            raise ValueError("Incorrect settings")
        for entry in tables[0]['changes']:
            if entry not in tables[1]['changes']:
                continue
            board=chess.Board(entry['fen'])
            best=proof(engine,board,440000,reference=True)
            scores=[proof(engine,board,440000,board.parse_san(m),reference=True) for m in entry['chosen']]
            changes.append(dict(**entry, reference=best, choices=scores, delta=scores[1]['cp']-scores[0]['cp']))
    return dict(engines=tables[0]['engines'],teacher=previous['sha256'],requested=440000,changes=changes)


if __name__=='__main__':
    print(json.dumps(assess(*map(Path,sys.argv[1:])),indent=2))
