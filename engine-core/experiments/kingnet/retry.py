"""Check whether the nine depth-zero turns recur on exact histories."""
import json,sys,chess.engine
from pathlib import Path
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parents[1]/'scripts'))
from gauntlet import configure,digest
work,rel=map(Path,sys.argv[1:])
ids=json.loads((here/'builds.json').read_text())
out=[]
for tag in ['net-clock','lite-clock']:
    path=here/(tag+'.jsonl')
    assert digest(path)==json.loads(path.with_suffix('.json').read_text())[tag]['log_sha256']
    hdr,*pairs,summary=map(json.loads,path.read_text().splitlines())
    for row in pairs:
        for g in row['games']:
            b=chess.Board()
            for tok in row['opening'].split():b.push_uci(tok)
            for pos,(move,(nodes,depth)) in enumerate(zip(g['moves'].split(),g['search'],strict=True)):
                if not nodes or not depth:
                    j=g['white']^(pos%2)
                    model=tag.split('-')[0] if j==0 else 'direct'
                    exe=work/model if j==0 else rel
                    assert digest(exe)==ids[model]==hdr['engine_sha256'][j]
                    repeats=[]
                    for _ in range(3):
                        with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=60) as e:
                            configure(e)
                            result=e.play(b,chess.engine.Limit(time=hdr['ms']/1000),game=object(),info=chess.engine.INFO_BASIC)
                            assert result.move in b.legal_moves
                            repeats.append(dict(move=result.move.uci(),nodes=result.info['nodes'],depth=result.info['depth']))
                    out.append(dict(tag=tag,model=model,round=row['index']+1,ply=b.ply()+1,fen=b.fen(),
                        requested_ms=hdr['ms'],actual_ms=g['elapsed_ms'][j][pos//2],original=move,repeats=repeats))
                b.push_uci(move)
assert len(out)==9
print(json.dumps(out,indent=2))
