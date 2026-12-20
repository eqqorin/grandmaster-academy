// The old competition no longer ships. Historical results stay in PostgreSQL.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
for(const file of ["index.html","entry.js","navigation.js","players.js","sw.js"]){
  const source=readFileSync(file,"utf8");
  assert.doesNotMatch(source,/Royal Sprint|["']sprint["']|sprintProfile|sprint\.js/,file);
}
console.log("PASS Royal Sprint retired from navigation, profile requests and PWA assets");
