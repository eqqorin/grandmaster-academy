// Integration fixtures live only in a disposable in-memory PostgreSQL database.
import { start, call } from "./game-db.mjs";
import { command } from "../supabase/functions/academy-play/rules.js";
import { Chess } from "../assets/chess.mjs";
import { createInterface } from "node:readline";
const db = await start();
const users = {};
for (const n of [1, 2]) {
  const id = "00000000-0000-0000-0000-00000000000" + n;
  await db.query("insert into auth.users(id) values ($1)", [id]);
  users["Bearer test" + n] = "u:" + id;
}
console.log("ready");
for await (const line of createInterface({ input: process.stdin })) {
  try {
    const { authorization, input } = JSON.parse(line);
    if (!users[authorization]) throw Error("No user");
    console.log(
      JSON.stringify(
        await command(Chess, call(db), users[authorization], input),
      ),
    );
  } catch (err) {
    console.log(JSON.stringify({ error: err.message }));
  }
}
await db.close();
