"""Audit turns where the speed trial returned a move without a completed depth."""
from trace import here, ids, proof, digest, require, configure, Path, analyze, json, sys, chess
from contextlib import ExitStack


def review(logs,paths):
    require(list(map(digest,paths))==[ids[n] for n in ['reference','direct','speed']])
    with ExitStack() as stack:
        sf,rel,trial=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=120)) for p in paths]
        require(configure(sf,True)==proof)
        for log in logs:
            header,*pairs,summary=map(json.loads,log.read_text().splitlines())
            require(header['engine_sha256']==[ids['speed'],ids['reference']] and summary['complete'])
            for row in pairs:
                for g in row['games']:
                    b=chess.Board()
                    for m in row['opening'].split():b.push_uci(m)
                    for i,(token,(nodes,depth)) in enumerate(zip(g['moves'].split(),g['search'],strict=True)):
                        if not depth:
                            require(g['white']==i%2)
                            choices=[analyze(e,b,60000) for e in [rel,trial]]
                            ref=analyze(sf,b,600000)
                            moves={token,ref['move'],*(r['move'] for r in choices)}
                            forced=[analyze(sf,b,600000,b.parse_uci(m)) for m in sorted(moves)]
                            yield dict(match=log.stem,round=row['index']+1,ply=b.ply()+1,fen=b.fen(),
                                       ms=g['elapsed_ms'][0][i//2],nodes=nodes,played=b.san(b.parse_uci(token)),
                                       reference=ref,retries=choices,forced=forced)
                        b.push_uci(token)

if __name__=='__main__':
    logs=sorted(here.glob('speed-*.jsonl'))
    print(json.dumps(list(review([p for p in logs if p.stem!='speed-parent'],list(map(Path,sys.argv[1:])))),indent=2))
