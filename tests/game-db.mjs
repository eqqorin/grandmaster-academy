import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
export async function start() {
  const db = new PGlite();
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz default now());
 create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
 create function auth.jwt() returns jsonb language sql as $$ select '{}'::jsonb $$;
 create schema realtime;
 create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$select null::void$$;`);
  await db.exec(readFileSync("schema.sql", "utf8"));
  await db.exec(
    readFileSync("supabase/migrations/202610010001_play.sql", "utf8"),
  );
  await db.exec(
    readFileSync("supabase/migrations/202610010002_accounts.sql", "utf8"),
  );
  await db.exec(
    readFileSync("supabase/migrations/202610010003_fair_play.sql", "utf8"),
  );
  await db.exec(
    readFileSync("supabase/migrations/202610010005_casual_queue.sql", "utf8"),
  );
  return db;
}
export const call =
  (db) =>
  async (actor, op, args = {}) =>
    (
      await db.query("select public.academy_play($1,$2,$3::jsonb) as state", [
        actor,
        op,
        JSON.stringify(args),
      ])
    ).rows[0].state;
