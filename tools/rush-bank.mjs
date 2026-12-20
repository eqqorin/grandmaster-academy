import { readFileSync } from "node:fs";
const data = JSON.parse(
  readFileSync(new URL("../assets/problems.json", import.meta.url)),
);
console.log(`insert into academy.rush_bank(id,fen,line,rating)
select x->>0,x->>1,array(select jsonb_array_elements_text(x->2)),(x->>3)::int
from jsonb_array_elements('${JSON.stringify(data).replaceAll("'", "''")}'::jsonb) x on conflict(id) do nothing;`);
