// Check new losses independently of the python-chess replay. No engine queries.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {strictEqual} from 'node:assert';
import {Chess} from '../../../assets/chess.mjs';
import {gameAudit, summarize, replayProposals} from './study.mjs';

const name = 'protected-external';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const manifest = JSON.parse(read('matches.json'));
const file = read(name + '.pgn');
const hash = createHash('sha256').update(file).digest('hex');
strictEqual(hash, manifest[name].pgn_sha256);
const collection = file.trim().split(/\n\s*\n(?=\[Event )/g).map(pgn => [name, pgn]);
const games = collection.map(([source, pgn]) => gameAudit(Chess, pgn, source, manifest));
const {report, critical} = summarize(games, manifest, [], [name]);
const proposals = replayProposals(Chess, collection);
strictEqual(report.turns, manifest[name].turns[0]);
strictEqual(proposals.totals.turns, report.turns);
console.log(JSON.stringify({hash, report, critical, proposals}, null, 2));
