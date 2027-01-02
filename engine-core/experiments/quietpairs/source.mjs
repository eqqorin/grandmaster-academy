import {readFileSync} from 'node:fs';
export const prefix='quietpairs', offset=24, count=32, externalPairs=12, parentPairs=20;
export const bookFile='../rookrace/development.pgn', bookCount=256, testsFile='screen.json';
export const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
