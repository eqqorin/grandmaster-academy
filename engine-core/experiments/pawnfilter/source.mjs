import {readFileSync} from 'node:fs';
export const prefix='pawnfilter', offset=184, count=32, externalPairs=12, parentPairs=20;
export const bookFile='../rookrace/development.pgn', bookCount=256, testsFile='lock.json';
export const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
