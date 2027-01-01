// Locations and frozen opening ranges shared by the independent audits.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const schedule = new Map([
  [undefined,     ['./',           'race',      0, 32, 'positions.json']],
  ['--scouts',    ['../scouts/',   'scout',     0, 40, 'depth.json']],
  ['--incursion', ['../incursion/','incursion',40, 32, 'screen.json']],
  ['--repetitions', ['../repetitions/', 'visit', 72, 32, 'screen.json']],
  ['--approach', ['../approach/', 'approach', 104, 32, 'screen.json']],
  ['--shelter', ['../shelter/', 'shelter', 136, 32, 'screen.json']],
  ['--lifts', ['../lifts/', 'lift', 168, 32, 'screen.json']],
  ['--escapes', ['../escapes/', 'escape', 200, 56, 'screen.json', 16, 20]],
  ['--dispatch', ['../dispatch/', 'dispatch', 0, 36, 'screen.json', 12]],
  ['--levers', ['../levers/', 'levers', 36, 52, 'screen.json', 12, 20]],
  ['--storm', ['../levers/storm/', 'storm', 88, 52, 'screen.json', 12, 20]],
  ['--pawnnet', ['../pawnnet/', 'pawnnet', 140, 52, 'screen.json', 12, 20]],
  ['--rookrace', ['../rookrace/', 'rookrace', 192, 52, 'screen.json', 12, 20]],
  ['--lanes', ['../rookrace/lanes/', 'lanes', 0, 12, 'screen.json', 12]],
  ['--firstpass', ['../firstpass/', 'firstpass', 12, 12, 'screen.json', 12]],
]);
const choice = process.argv[2];
assert(schedule.has(choice) && process.argv.length <= 3);
export const [directory, prefix, offset, count, testsFile, externalPairs = 8, parentPairs = 0] = schedule.get(choice);
export const bookFile = choice === '--firstpass' ? '../rookrace/development.pgn'
  : choice === '--lanes' ? '../development.pgn'
  : choice === '--storm' ? '../../escapes/development.pgn'
  : ['--dispatch','--levers','--pawnnet','--rookrace'].includes(choice) ? '../escapes/development.pgn'
  : choice ? '../continuation/development.pgn' : 'development.pgn';
export const bookCount = choice ? 256 : 32;
const root = new URL(directory, import.meta.url);
export const read = path => readFileSync(new URL(path,root),'utf8');
