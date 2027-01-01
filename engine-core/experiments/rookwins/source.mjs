import {readFileSync} from 'node:fs';
export const prefix='rookwins', offset=32, count=32, externalPairs=12, parentPairs=20;
export const bookFile='../rookhold/development.pgn', bookCount=64, testsFile='lock.json';
export const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
