import {stripTypeScriptTypes} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
const js = stripTypeScriptTypes(readFileSync('lib/openings.ts','utf8'));
writeFileSync('lib/openings.mjs','// Generated from lib/openings.ts by tools/build-openings.mjs\n'+js.replace(/ +$/gm,''));
