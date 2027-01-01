import {readFileSync} from 'node:fs';
export const prefix='lantern', offset=20, count=20, externalPairs=8, parentPairs=12;
export const bookFile='../invasion/development.pgn', bookCount=64, testsFile='lock.json';
export const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
