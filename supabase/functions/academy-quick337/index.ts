import { Chess } from "npm:chess.js@1.4.0";
import { quickHandler } from "./handler.mjs";
import { puzzles } from "./positions.mjs";
const base = Deno.env.get("SUPABASE_URL")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
function post(url: string, body: object, bearer = "Bearer " + service) {
  return fetch(base + url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(6500),
    headers: {
      "content-type": "application/json",
      apikey: service,
      authorization: bearer,
    },
    body: JSON.stringify(body),
  });
}
async function rpc(op: string, proof_hash: string | null, details: object) {
  const response = await post("/rest/v1/rpc/academy_quick337", {
    op,
    proof_hash,
    details,
  });
  if (!response.ok) throw Error("Service unavailable");
  return await response.json();
}
async function member(auth: string | null, account: string) {
  if (!auth || !/^Bearer [^ ]+$/.test(auth)) return false;
  const r = await fetch(base + "/auth/v1/user", {
    headers: { apikey: service, authorization: auth },
    redirect: "error",
    signal: AbortSignal.timeout(5500),
  });
  if (!r.ok) return false;
  const user = await r.json();
  if (!user.email_confirmed_at || user.is_anonymous || user.id !== account)
    return false;
  const m = await post("/rest/v1/rpc/academy_membership", {}, auth);
  if (!m.ok) return false;
  const profile = await m.json();
  return (
    profile?.verified === true &&
    typeof profile.handle === "string" &&
    !!profile.handle.trim()
  );
}
Deno.serve(
  quickHandler({
    Chess,
    puzzles,
    rpc,
    member,
    origin: "https://gmacademy.app",
  }),
);
