import { Chess } from "npm:chess.js@1.4.0";
import { command } from "./rules.js";
const base = Deno.env.get("SUPABASE_URL")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization,apikey,content-type,x-development",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: cors });
const hash = async (s: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
async function rpc(actor: string, op: string, args: object) {
  const result = await fetch(base + "/rest/v1/rpc/academy_play", {
    method: "POST",
    headers: {
      apikey: service,
      Authorization: "Bearer " + service,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ actor, op, args }),
  });
  const value = await result.json();
  if (!result.ok)
    throw Error(
      value.code === "23505"
        ? "Name already taken"
        : value.code === "P0001"
          ? value.message
          : "Game service unavailable",
    );
  return value;
}
// Development deployments replace this marker with a digest and require a separate capability.
const developmentDigest: string = "DEVELOPMENT_ONLY";
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply({ error: "POST required" }, 405);
  if (
    developmentDigest &&
    (await hash(req.headers.get("x-development") || "")) !== developmentDigest
  )
    return reply({ error: "Development access required" }, 403);
  try {
    const raw = await req.text();
    if (raw.length > 1500) return reply({ error: "Request too large" }, 413);
    const input = JSON.parse(raw);
    let actor: string;
    const token = req.headers.get("authorization");
    if (token) {
      const res = await fetch(base + "/auth/v1/user", {
        headers: { apikey: service, Authorization: token },
      });
      if (!res.ok) return reply({ error: "Sign in again" }, 401);
      const user = await res.json();
      if (!user.email_confirmed_at || !user.id)
        return reply({ error: "Verify your email" }, 403);
      actor = "u:" + user.id;
    } else {
      if (
        typeof input.guest !== "string" ||
        !/^[a-f0-9]{64}$/.test(input.guest)
      )
        return reply({ error: "Session required" }, 401);
      actor = "g:" + (await hash(input.guest));
    }
    return reply(await command(Chess, rpc, actor, input));
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    const allowed = [
      "Sign in to match",
      "Invalid game code",
      "Invalid move",
      "Stale game",
      "Wait for your turn",
      "Name already taken",
      "Invalid player name",
      "Game unavailable",
      "Resume your existing game",
      "Invite unavailable",
      "Choose a player name",
      "No completed game",
      "Action unavailable",
      "Please wait a minute",
      "Verify your email",
      "Waiting for opponent",
      "Game service unavailable",
    ];
    return reply(
      { error: allowed.includes(message) ? message : "Request rejected" },
      400,
    );
  }
});
