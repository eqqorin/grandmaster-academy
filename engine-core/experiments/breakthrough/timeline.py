"""Postgame audit. No move suggestions are sent to either player during play."""
from pathlib import Path
import sys, json, chess.engine, statistics
from start import configure, digest, here
sys.path.insert(0,str(here.parent/'initiative'))
from review import analyze

def games(extra):
    for name in (['finish'] if extra else ['stride','finish']):
        tags=['reserve-'+str(i) for i in range(6)] if extra else ['fast','swift','long','deep','start']
        for tag in tags:
            key=name+'-'+tag
            raw=list(map(json.loads,(here/(key+'.jsonl')).read_text().splitlines()))
            if tag=='start':
                for row in raw:yield key,-1,[],row['game']
            else:
                assert raw[-1]['complete']
                for row in raw[1:-1]:
                    for g in row['games']:
                        yield key,row['index'],row['opening'].split(),g

def scan(sf,tag,ix,opening,g):
    b=chess.Board()
    for move in opening:b.push_uci(move)
    white=not g['white']
    rows=[]
    major=[]
    for i,token in enumerate(g['moves'].split()):
        if b.turn==white:
            if not b.castling_rights and len(b.piece_map())==3 and b.rooks|b.queens:
                major.append([b.fullmove_number, b.fen(), 'attack' if b.occupied_co[white] & (b.rooks|b.queens) else 'defend'])
            if b.fullmove_number in (9,13,17,21,25,29,33):
                choice=analyze(sf,b,60000)
                mv=b.parse_uci(token)
                n,d=g['search'][i]
                rows.append(dict(turn=b.fullmove_number,played=b.san(mv),nodes=n,depth=d,fen=b.fen(),reference=choice))
        b.push_uci(token)
    assert b.is_game_over(claim_draw=True)
    return dict(tag=tag,index=ix,white=white,score=g['score'],plies=b.ply(),major=major,screen=rows)

def summarize(rows):
    turns={}
    for t in (9,13,17,21,25,29,33):
        scores=[r['reference']['score'] for g in rows for r in g['screen'] if r['turn']==t]
        turns[t]=dict(active=len(scores),median_cp=statistics.median(scores),best=max(scores),
                      behind_150=sum(s<=-150 for s in scores),ahead_100=sum(s>=100 for s in scores))
    return dict(games=len(rows),turns=turns,major_games=sum(bool(g['major']) for g in rows),
                major_attacks=sum(any(r[2]=='attack' for r in g['major']) for g in rows),
                major_defenses=sum(any(r[2]=='defend' for r in g['major']) for g in rows))

if __name__=='__main__':
    engine=Path(sys.argv[1])
    proof=json.loads((here/'verified.json').read_text())
    assert digest(engine)==proof['sha256']
    extra=sys.argv[2]=='reserve'
    assert extra or sys.argv[2]=='initial'
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(engine.resolve()),timeout=120) as sf:
        assert configure(sf, True)==proof['reference']
        for args in games(extra):
            row=scan(sf,*args)
            rows.append(row)
            print(json.dumps(row),flush=True)
    assert len(rows)==(24 if extra else 52)
    print(json.dumps(summarize(rows)),file=sys.stderr)
