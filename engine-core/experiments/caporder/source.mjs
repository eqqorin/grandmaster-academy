import {readFileSync} from 'node:fs';
export const prefix='caporder', offset=40, count=24, externalPairs=8, parentPairs=16;
export const bookFile='../invasion/development.pgn', bookCount=64, testsFile='lock.json';
export const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
