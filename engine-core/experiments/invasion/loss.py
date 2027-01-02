"""Fixed-budget early decisions from the finished external match."""
from common import HERE,digest,load,require
from delay import search,check,configure
from contextlib import ExitStack
from pathlib import Path
import sys,json,chess.engine,chess.pgn

FAST=40000
SLOW=600000
PGN=HERE/'invasion-external.pgn'


def games():
    m=load(HERE/'matches.json')['invasion-external']
    require(m['pgn_sha256']==digest(PGN))
    with PGN.open() as f:
        for i in range(24):
            game=chess.pgn.read_game(f)
            require(game and not game.errors)
            side=game.headers['White'].startswith('gma-engine')
            require(side!=game.headers['Black'].startswith('gma-engine'))
            b=game.board()
            cases=[]
            for move in game.mainline_moves():
                if b.ply()>=16 and b.turn==side:
                    cases.append((b.copy(),b.san(move)))
                    if len(cases)==15:break
                b.push(move)
            yield i,cases
        require(chess.pgn.read_game(f) is None)


def flag(a,b):
    return a['score']>=-60 and a['score']-b['score']>=100


def evaluate(files=None,data=None):
    main,trial,ref,_=load(HERE/'lock.json')['engines']
    ids=[ref,main,trial,load(HERE/'searches.json')['guard']]
    evidence=dict(plan=digest(HERE/'LOSS.md'),gamefile=digest(PGN),binaries=ids,games=[])
    with ExitStack() as stack:
        if files:
            require([digest(x) for x in files]==ids)
            engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=180)) for p in files]
            sf=engines[0]
            require(configure(sf,True)==load(HERE/'verified.json')['reference'])
            for e in engines[1:]:configure(e)
        total=0
        summary=[]
        for i,cases in games():
            out=[]
            for j,(b,played) in enumerate(cases):
                total+=1
                if files:
                    free=search(sf,b,FAST)
                    forced=search(sf,b,FAST,played) if free['choice']!=played else free
                else:
                    record=data['games'][i][j]
                    free,forced=record[:2]
                for line in [free,forced]:check(b,line,FAST)
                require(forced['choice']==played)
                if free['choice']==played:require(free==forced)
                out.append([free,forced])
                if not flag(free,forced):continue
                alt=free['choice']
                if files:
                    repeats=[search(sf,b,SLOW,m) for m in (alt,played)]
                    guesses=[search(e,b,SLOW) for e in engines[1:]]
                else:
                    repeats,guesses=record[2:]
                require([x['choice'] for x in repeats]==[alt,played] and len(guesses)==3)
                for r in repeats+guesses:check(b,r,SLOW)
                out[-1].extend([repeats,guesses])
                a,c=repeats
                move=b.parse_san(alt)
                quiet=not (b.is_capture(move) or move.promotion or b.gives_check(move))
                summary.append(dict(game=i+1,ply=b.ply()+1,played=played,alternative=alt,quiet=quiet,
                                    fast=[free['score'],forced['score']],deep=[a['score'],c['score']],
                                    confirmed=flag(a,c),choices=[r['choice'] for r in guesses]))
                break
            evidence['games'].append(out)
    if not files:require(data==evidence)
    ok=[r for r in summary if r['confirmed']]
    return evidence,dict(checked=total,flagged=len(summary),confirmed=len(ok),quiet=sum(r['quiet'] for r in ok),
                         recovered=[sum(r['choices'][j]==r['alternative'] for r in ok) for j in range(3)],
                         rows=summary)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(evaluate(data=load(HERE/'early.json'))[1],indent=2))
    else:
        raw,report=evaluate(files=list(map(Path,sys.argv[1:])))
        print(json.dumps(raw,separators=(',',':')))
        print(report['checked'],report['flagged'],report['confirmed'],file=sys.stderr)
