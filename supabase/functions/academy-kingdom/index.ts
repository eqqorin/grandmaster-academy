const base = Deno.env.get("SUPABASE_URL")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const origins = new Set(["https://eqqorin.github.io", "https://gmacademy.app"]);
const commonHeaders = {
  Vary: "Origin",
  "Access-Control-Allow-Headers": "apikey,content-type,authorization",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Cache-Control": "no-store",
};
async function hash(value: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
class Upstream285 extends Error {
  readonly status: number;
  constructor(status:number) { super("Service temporarily unavailable"); this.status=status; }
}
async function upstream285(url:string, init:RequestInit) {
  try {
    const res=await fetch(url,{...init,redirect:"error",signal:globalThis.AbortSignal?.timeout?.(10000)});
    if(res.status>=500 || res.status===429) {
      await res.body?.cancel().catch(()=>{});
      throw new Upstream285(res.status===429?429:503);
    }
    return res;
  } catch(e) {
    if(e instanceof Upstream285) throw e;
    throw new Upstream285(503);
  }
}
async function call(name: string, body: object) {
  const r = await upstream285(base + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: {
      apikey: service,
      Authorization: "Bearer " + service,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const value = await r.json().catch(()=>{throw new Upstream285(503)});
  if (!r.ok)
    throw Error(
      value.code === "23505"
        ? "Name already taken"
        : value.code === "P0001"
          ? value.message
          : "Game service unavailable",
    );
  return value;
}
const allowed = new Set(["kingdom", "realm"]);
Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  const trusted = origins.has(origin);
  const headers = new Headers(commonHeaders);
  if (trusted) headers.set("Access-Control-Allow-Origin", origin);
  const reply = (data: unknown, status = 200) => {
    if(status===429)headers.set("Retry-After","60");
    return Response.json(data, { status, headers });
  };
  if (!trusted) return reply({ error: "Forbidden" }, 403);
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply({ error: "Forbidden" }, 403);
  try {
    if (Number(req.headers.get("content-length")) > 1500)
      return reply({ error: "Request too large" }, 413);
    const raw = await req.text();
    if (raw.length > 1500) return reply({ error: "Request too large" }, 413);
    const input = JSON.parse(raw);
    if(!input || typeof input!=="object" || Array.isArray(input)) return reply({error:"Invalid request"},400);
    if (!allowed.has(input.op))
      return reply({ error: "Unknown operation" }, 403);

    const token = req.headers.get("authorization");
    if (!token) return reply({error:"Sign in to continue"},401);
    if (token.length>8192 || !/^Bearer [a-zA-Z0-9._-]+$/.test(token))
      return reply({ error: "Invalid session" }, 401);
    const auth = await upstream285(base + "/auth/v1/user", {
      headers: { apikey: service, Authorization: token },
    });
    if (!auth.ok) return reply({ error: "Sign in again" }, 401);
    const user = await auth.json().catch(()=>{throw new Upstream285(503)});
    if (!user.id || !user.email_confirmed_at || user.is_anonymous)
      return reply({ error: "Verify your email" }, 403);
    const actor = "u:" + user.id;
    const player = await hash(actor);
    const ip =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      "unknown";
    const network = await hash(service + "|guest-limit|" + ip);
    const ok = await call("guest_budget", {
      network_key: network,
      player_key: player,
      creating: false,
    });
    if (ok !== true)
      return reply(
        { error: "Play limit reached. Please try again later." },
        429,
      );
    if (input.op === "realm") {
      const { pledge = null, handle = null } = input;
      if (
        pledge !== null &&
        (!token || !["dawn", "frost", "veil"].includes(pledge))
      )
        return reply({ error: "Sign in and choose a kingdom." }, 403);
      if (
        handle !== null &&
        (typeof handle !== "string" ||
          !/^[a-zA-Z][a-zA-Z0-9_]{2,19}$/.test(handle))
      )
        return reply({ error: "Enter a valid player name." }, 400);
      return reply(
        await call("realm_report", { actor, pledge, lookup_name: handle }),
      );
    }
    if (input.op === "kingdom") {
      if (
        typeof input.guest !== "string" ||
        !/^[a-f0-9]{64}$/.test(input.guest)
      )
        return reply({ error: "Browser identity required" }, 400);
      const device = await hash("kingdom-device:" + input.guest);
      return reply(
        await call("kingdom_state", { actor, device, period: input.period }),
      );
    }
    return reply({ error: "Unknown request" }, 400);
  } catch (e) {
    if(e instanceof SyntaxError) return reply({error:"Invalid request"},400);
    if(e instanceof Upstream285) {
      if(e.status===429)return reply({error:"Please try again later"},429);
      const ref=crypto.randomUUID();
      console.error(JSON.stringify({event:"upstream_unavailable",ref}));
      return reply({error:"Service temporarily unavailable",ref},503);
    }
    if(e instanceof Error && e.message==="Name already taken")return reply({error:e.message},409);
    return reply({error:"Request rejected"},400);
  }
});
