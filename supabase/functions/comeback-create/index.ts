import { Chess } from "npm:chess.js@1.4.0";
import { position } from "./validate.mjs";
const headers = {
  "Access-Control-Allow-Origin": "https://gmacademy.app",
  "Access-Control-Allow-Headers": "apikey,content-type",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Cache-Control": "no-store",
};
Deno.serve(async (req) => {
  const reply = (body: unknown, status = 200) =>
    Response.json(body, { status, headers });
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply(null, 405);
  if (req.headers.get("origin") !== "https://gmacademy.app")
    return reply(null, 403);
  // Guest-capable public client, never trust client-supplied user IDs.
  const keys = Object.values(
    JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}"),
  );
  if (!keys.includes(req.headers.get("apikey"))) return reply(null, 401);
  if (Number(req.headers.get("content-length")) > 1024) return reply(null, 413);
  let args;
  try {
    const body = await req.text();
    if (body.length > 1024) return reply(null, 413);
    args = position(Chess, JSON.parse(body));
  } catch {
    return reply(null, 400);
  }
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const response = await fetch(
    Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/publish_comeback",
    {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
    },
  );
  if (!response.ok) {
    await response.body?.cancel();
    return reply(null, 503);
  }
  return reply({ id: await response.json() });
});
