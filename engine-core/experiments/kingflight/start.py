"""Maximum-skill reference pair, playing from the standard initial position."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys
import chess.engine

here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parents[1]/'scripts'))
from gauntlet import play, digest, configure

def require(condition):
    if not condition:
        raise ValueError("Mismatched match settings, identities or play")

def run(us,reference,ms=1000):
    require(ms in (1000,3000))
    hashes=json.loads((here/{'guard':'guard-builds.json','tempo':'tempo/builds.json'}.get(sys.argv[3],'builds.json')).read_text())
    require(digest(us)==hashes[sys.argv[3]] and digest(reference)==hashes['reference'])
    proof=json.loads((here.parent/'initiative/verified.json').read_text())
    for white in ([int(sys.argv[4])] if len(sys.argv)>4 else (0,1)):
        with ExitStack() as stack:
            engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=60)) for exe in [us,reference]]
            configure(engines[0])
            settings=configure(engines[1],True)
            require(settings==proof['reference'])
            names=[e.id['name'] for e in engines]
            game=play(engines,chess.Board(),white,chess.engine.Limit(time=ms/1000))
            print(json.dumps(dict(ms=ms,engines=names,hashes=[digest(us),digest(reference)],
                                  reference=settings,game=game)),flush=True)

if __name__=='__main__':
    run(Path(sys.argv[1]),Path(sys.argv[2]),int(sys.argv[5]) if len(sys.argv)==6 else 1000)
