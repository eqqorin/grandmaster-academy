// Run with Node from a full checkout. Nothing in this module is shipped to clients.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {deepStrictEqual} from 'node:assert';
import {Chess} from '../../../assets/chess.mjs';
import {study} from './study.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const verify = (pgn, sha) => deepStrictEqual(createHash('sha256').update(pgn).digest('hex'), sha);
const report = study(Chess, read, verify);
const expected = JSON.parse(read('threats/report.json'));
deepStrictEqual(report, expected);
console.log(JSON.stringify(report, null, 2));
