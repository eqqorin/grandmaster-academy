"""Verify the three previously drawn games and look for overlooked chances."""
from pathlib import Path
import sys,json,chess.pgn,chess.engine
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parents[1]/'scripts'))
from gauntlet import digest,configure
work,sf=map(Path,sys.argv[1:])
out={}
with chess.engine.SimpleEngine.popen_uci(str(sf.resolve())) as e:
    expected=configure(e,True)
    assert expected==json.loads((here.parent/'kingnet/verified.json').read_text())['reference']
    for tag in ('context','visit','pawnfilter'):
        source=work/'sibling'/(tag+'.pgn')
        h,*rows,last=map(json.loads,source.with_suffix('.jsonl').read_text().splitlines())
        assert last['complete'] and last['draws']==1 and last['wins']==0 and h['ms']==150 and h['full_reference']
        with source.open() as stream:
            for row in rows:
                for g in row['games']:
                    rec=chess.pgn.read_game(stream)
                    if g['score']!=.5:continue
                    assert row['reference']==expected and g['white']==0 and not rec.errors
                    assert rec.headers['Result']=='1/2-1/2' and rec.headers['Black'].startswith('Stockfish 19')
                    moves=(row['opening']+' '+g['moves']).split()
                    assert [m.uci() for m in rec.mainline_moves()]==moves
                    b=chess.Board()
                    options=[]
                    for token in moves:
                        assert not b.is_game_over() and not b.is_repetition(3) and not b.is_fifty_moves()
                        if b.ply()>=16 and b.turn:
                            r=e.analyse(b,chess.engine.Limit(nodes=40000),game=object())
                            options.append((r['score'].relative.score(mate_score=5000),b.ply(),b.copy(),token))
                        b.push_uci(token)
                    assert b.is_repetition(3) or b.is_fifty_moves()
                    checks=[]
                    for cp,i,root,actual in sorted(options,key=lambda a:-a[0])[:3]:
                        r=e.analyse(root,chess.engine.Limit(nodes=600000),game=object())
                        forced=e.analyse(root,chess.engine.Limit(nodes=600000),game=object(),root_moves=[root.parse_uci(actual)])
                        checks.append(dict(ply=i+1,fen=root.fen(),screen=cp,move=actual,best=r['pv'][0].uci(),cp=r['score'].relative.score(mate_score=5000),forced=forced['score'].relative.score(mate_score=5000)))
                    out[tag]=dict(source=digest(source),hashes=h['engine_sha256'],round=row['index']+1,plies=b.ply(),
                        termination=g['termination'],final=b.fen(),checks=checks)
assert len(out)==3
print(json.dumps(out,indent=2))
