"""Rescore actual positions from the four timed Stockfish series, counting early mates."""
from pathlib import Path
import sys,json,chess.engine,statistics
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here.parent/'initiative'),str(here.parents[1]/'scripts')]
from gauntlet import configure,digest
from review import analyze
from audit import require
ids=json.loads((here/'builds.json').read_text())

def records(engine,tag):
    path=here/(tag+'.jsonl')
    metadata=json.loads((here/(tag+'.json')).read_text())[tag]
    require(digest(path)==metadata['log_sha256'])
    header,*pairs,summary=map(json.loads,path.read_text().splitlines())
    require(summary['complete'] and header['engine_sha256']==[ids[tag.split('-')[0]],ids['reference']])
    for pair in pairs:
        for g in pair['games']:
            color=g['white']==0
            moves=(pair['opening']+' '+g['moves']).split()
            b=chess.Board()
            data=[]
            for n in [16,20,24]:
                for tok in moves[b.ply():2*n]:b.push_uci(tok)
                material=sum(v*(len(b.pieces(k,color))-len(b.pieces(k,not color))) for k,v in enumerate([1,3,3,5,9],1))
                if b.is_game_over():
                    winner=b.outcome().winner
                    ev=0 if winner is None else (5000 if winner==color else -5000)
                    r={}
                else:
                    require(b.ply()==2*n)
                    r=analyze(engine,b,300000)
                    ev=r['score']*(1 if color==b.turn else -1)
                data.append(dict(after=n,cp=ev,material=material,fen=b.fen(),ply=b.ply(),analysis=r))
            yield dict(match=tag,round=pair['index']+1,white=color,checks=data)

if __name__=='__main__':
    if len(sys.argv)>1:
        exe=Path(sys.argv[1])
        require(digest(exe)==ids['reference'])
        with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=120) as e:
            require(configure(e,True)==json.loads((here.parent/'exchanges/verified.json').read_text())['reference'])
            for tag in ['net-external','net-longer','lite-external','lite-longer']:
                for row in records(e,tag):
                    print(json.dumps(row,separators=(',',':')),flush=True)
    else:
        rows=list(map(json.loads,(here/'checkpoints.jsonl').read_text().splitlines()))
        require(len(rows)==48)
        results={}
        for tag in ['net','lite','all']:
            games=[r for r in rows if tag=='all' or r['match'].startswith(tag)]
            results[tag]=[]
            for i,n in enumerate([16,20,24]):
                d=[r['checks'][i] for r in games]
                require(all(c['after']==n for c in d))
                results[tag].append(dict(after=n,games=len(d),median_cp=statistics.median(c['cp'] for c in d),
                    at_least_equal_material=sum(c['material']>=0 for c in d),
                    behind_150_or_more=sum(c['cp']<=-150 for c in d),
                    both=sum(c['cp']<=-150 and c['material']>=0 for c in d),early_end=sum(c['ply']<2*n for c in d)))
        print(json.dumps(results,indent=2))
