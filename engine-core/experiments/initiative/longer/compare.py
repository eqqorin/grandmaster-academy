"""Recheck the identities and moves of the internal 32-pair comparison."""
from verify import require, here, digest, hashes, archive, report, book, clock, save
import json

log=here/'compare.jsonl'
summary=report(log,book)
require(summary['hashes']==[hashes['initiative-parent'],hashes['release']])
require(summary['requested_ms'] is None and summary['nodes_per_move']==12000)
require(summary['offset']==113 and summary['opening_pairs']==32 and summary['jobs']==5)
pgn=save('compare.pgn',archive(log,book))
games=[g for r in log.read_text().splitlines()[1:-1] for g in json.loads(r)['games']]
summary.update(log_sha256=digest(log),pgn_sha256=digest(pgn),clocks=clock(games))
save('comparison.json',{'compare':summary})
print(summary['wins'],summary['draws'],summary['losses'])
