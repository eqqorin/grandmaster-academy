from start import here, digest, Path, sys, json
work,parent,sf=map(Path,sys.argv[1:])
old=json.loads((here.parent/'breakthrough/builds.json').read_text())
assert digest(sf)==old['reference'] and digest(parent)==old['finish']
print(json.dumps(dict(direct=digest(parent),reference=digest(sf),suite=digest(here/'development.pgn'),
                     king=digest(work/'king'),reply=digest(work/'reply')),indent=2))
