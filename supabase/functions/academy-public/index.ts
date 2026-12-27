import { Chess } from "npm:chess.js@1.4.0";
import { command, academyEvent } from "./rules.js";
const base = Deno.env.get("SUPABASE_URL")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const origins = new Set(["https://eqqorin.github.io", "https://gmacademy.app"]);
const commonHeaders = {
  Vary: "Origin",
  "Access-Control-Allow-Headers": "apikey,content-type,authorization",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Cache-Control": "no-store",
};
const encoder336 = new TextEncoder();
const hex336 = Array.from({length:256},(_,n)=>n.toString(16).padStart(2,"0"));
async function hash(value: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256",encoder336.encode(value)));
  let out="";
  for(const byte of bytes)out+=hex336[byte];
  return out;
}
// Concurrent frames behind the same NAT can share the pending digest only.
// Drop it immediately on settlement. Each frame still spends its own budget.
const computing336=new Map<string,Promise<string>>();
function networkHash336(ip:string){
  const prior=computing336.get(ip);
  if(prior)return prior;
  const value=hash(service+"|guest-limit|"+ip);
  if(computing336.size>=64)return value;
  const task=value.finally(()=>computing336.delete(ip));
  computing336.set(ip,task);
  return task;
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
const allowed = new Set([
  "community",
  "exhibition",
  "events",
  "social",
  "pick",
  "contact",
  "leaders",
  "queue",
  "profile",
  "lobby",
  "friend",
  "join",
  "read",
  "move",
  "resign",
  "cancel",
  "offer",
  "accept",
  "decline",
  "rematch",
]);
Deno.serve(async (req: Request) => {
  if (req.headers.get("upgrade")?.toLowerCase() === "websocket") {
    const origin = req.headers.get("origin") || "";
    if (req.method !== "GET" || !origins.has(origin)) return new Response(null, {status:403});
    const {socket,response} = Deno.upgradeWebSocket(req);
    // Credentials stay in the TLS frame, never the URL. Reuse the HTTP validator,
    // including real gateway IP, fresh auth, rate budget, legality and version.
    let busy = false;
    let gameId = "";
    socket.onmessage = async ({data}) => {
      if (busy || typeof data !== "string" || data.length > 7200) {
        socket.close(1008);
        return;
      }
      busy = true;
      try {
        const {n,body,token} = JSON.parse(data);
        if (typeof n !== "string" || n.length > 40 || body?.op !== "move" ||
            typeof body.id !== "string" || (gameId && body.id !== gameId) ||
            (token != null && (typeof token !== "string" || token.length>6000))) {
          socket.close(1008);
          return;
        }
        gameId = body.id;
        const headers = new Headers({origin});
        for (const field of ["cf-connecting-ip","x-forwarded-for"]) {
          const value = req.headers.get(field);
          if (value) headers.set(field,value);
        }
        if (token) headers.set("authorization","Bearer " + token);
        // The handshake already checked origin and method. Use the same
        // authenticated command path without two in-memory HTTP streams.
        const result = await executeCommand({headers,text:async()=>JSON.stringify(body)});
        if (socket.readyState === 1)
          socket.send(JSON.stringify(result.status===200 ? {n,data:result.data} : {n,error:result.data.error}));
      } catch {
        if (socket.readyState === 1) socket.close(1008);
      } finally { busy = false; }
    };
    return response;
  }
  return handle(req);
});

async function handle(req: Request) {
  const origin = req.headers.get("origin") || "";
  const trusted = origins.has(origin);
  const headers = new Headers(commonHeaders);
  if (trusted) headers.set("Access-Control-Allow-Origin", origin);
  const reply = (data: unknown, status = 200) => {
    if(status===429)headers.set("Retry-After","60");
    return Response.json(data, { status, headers });
  };
  if (!trusted) return reply({ error: "Forbidden" }, 403);
  if (req.method === "OPTIONS") {
    // Cache the browser's preflight permission only. Every POST is still authenticated
    // and rate limited, and game responses always carry Cache-Control: no-store.
    headers.set("Access-Control-Max-Age", "600");
    return new Response(null, { headers });
  }
  if (req.method !== "POST") return reply({ error: "Forbidden" }, 403);
  const result = await executeCommand(req);
  return reply(result.data,result.status);
}

async function executeCommand(req: Pick<Request,"headers"|"text">) {
  const reply = (data: any, status=200) => ({data,status});
  try {
    if (Number(req.headers.get("content-length")) > 8192)
      return reply({ error: "Request too large" }, 413);
    const raw = await req.text();
    if (raw.length > 8192) return reply({ error: "Request too large" }, 413);
    const input = JSON.parse(raw);
    if(!input || typeof input!=="object" || Array.isArray(input)) return reply({error:"Invalid request"},400);
    if (
      !["contact", "social", "events", "exhibition"].includes(input.op) &&
      raw.length > 1500
    )
      return reply({ error: "Request too large" }, 413);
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
    const ip =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      "unknown";
    // Independent budget identifiers, both required before the canonical read.
    const [player,network] = await Promise.all([hash(actor),networkHash336(ip)]);
    // The server still reads the canonical history before every move. The read
    // and budget check share one database round trip, including rejected reads.
    const liveRead = ["read","move"].includes(input.op) &&
      typeof input.id === "string" &&
      /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(input.id);
    const snapshot = liveRead ? await call("academy_live_read", {
      actor,target:input.id,network_key:network,player_key:player,
    }) : null;
    const ok = liveRead ? !snapshot?.limited : await call("guest_budget", {
      network_key: network,
      player_key: player,
      creating: ["friend", "rematch", "queue"].includes(input.op),
    });
    if (ok !== true)
      return reply(
        { error: "Play limit reached. Please try again later." },
        429,
      );
    if (input.op === "events" || input.op === "exhibition")
      return reply(await academyEvent(Chess, call, actor, input));
    if (input.op === "pick") {
      const { task, date, puzzle, move } = input;
      if (!["results", "vote", "insights"].includes(task))
        return reply({ error: "Unknown operation" }, 403);
      if (task !== "results" && !token)
        return reply({ error: "Sign in to participate" }, 403);
      if (task === "insights")
        return reply(
          await call("academy_pick", {
            actor,
            task,
            target: null,
            puzzle_id: null,
            uci: null,
          }),
        );
      if (
        typeof date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        typeof puzzle !== "string" ||
        !/^[a-zA-Z0-9]{5}$/.test(puzzle)
      )
        return reply({ error: "Poll unavailable" }, 400);
      const params = { actor, target: date, puzzle_id: puzzle };
      if (task === "vote") {
        if (
          typeof move !== "string" ||
          !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)
        )
          return reply({ error: "Invalid move" }, 400);
        const row = await call("academy_pick", {
          ...params,
          task: "position",
          uci: null,
        });
        if (
          !new Chess(row.fen)
            .moves({ verbose: true })
            .some((m) => m.lan === move)
        )
          return reply({ error: "Invalid move" }, 400);
        return reply(
          await call("academy_pick", { ...params, task: "record", uci: move }),
        );
      }
      return reply(
        await call("academy_pick", { ...params, task: "results", uci: null }),
      );
    }
    if (input.op === "social") {
      const { task, id, name, body, nonce, moves } = input;
      if (
        typeof task !== "string" ||
        task.length > 20 ||
        [id, nonce].some(
          (v) =>
            v !== undefined &&
            (typeof v !== "string" ||
              !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v)),
        ) ||
        (name !== undefined &&
          (typeof name !== "string" || name.length > 28)) ||
        (body !== undefined &&
          (typeof body !== "string" || body.length > 700)) ||
        (moves !== undefined &&
          (!Array.isArray(moves) ||
            moves.length > 30 ||
            moves.some(
              (m: unknown) =>
                typeof m !== "string" ||
                !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m),
            )))
      )
        return reply({ error: "Invalid message" }, 400);
      if (!token && !["clubs", "openings", "activity"].includes(task))
        return reply({ error: "Sign in to use this feature" }, 403);
      return reply(
        await call("academy_social", {
          actor,
          task,
          payload: { id, name, body, nonce, moves },
        }),
      );
    }
    if (input.op === "contact") {
      const { task, id, nonce, body, topic } = input;
      if (
        typeof task !== "string" ||
        task.length > 24 ||
        [id, nonce].some(
          (v) =>
            v !== undefined &&
            (typeof v !== "string" ||
              !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v)),
        ) ||
        (body !== undefined &&
          (typeof body !== "string" || body.length > 1000)) ||
        (topic !== undefined && typeof topic !== "string")
      )
        return reply({ error: "Invalid message" }, 400);
      return reply(
        await call("academy_contact", {
          actor,
          network_key: network,
          task,
          payload: { id, nonce, body, topic },
        }),
      );
    }
    if (input.op === "community")
      return reply(await call("academy_community_counts", {}));
    const rpc = async (actor: string, op: string, args: object) => {
      if (op === "read" && liveRead) {
        if (!snapshot || snapshot.denied) throw Error("Game unavailable");
        if (input.stream !== 73) delete snapshot.stream73;
        return snapshot;
      }
      const stream = input.stream === 73 && (op === "queue" || op === "join");
      return call("academy_play", { actor, op, args: stream ? {...args,stream:73} : args });
    };
    return reply(await command(Chess, rpc, actor, input));
  } catch (e) {
    if(e instanceof SyntaxError) return reply({error:"Invalid request"},400);
    if(e instanceof Upstream285) {
      if(e.status===429)return reply({error:"Please try again later"},429);
      const ref=crypto.randomUUID();
      console.error(JSON.stringify({event:"upstream_unavailable",ref}));
      return reply({error:"Service temporarily unavailable",ref},503);
    }
    const message = e instanceof Error ? e.message : "";
    return reply(
      {
        error: [
          "Owner only",
          "Vote unavailable",
          "Lesson unavailable",
          "Poll unavailable",
          "Invalid player name",
          "Invalid club name",
          "Already in a club",
          "Club full",
          "Club unavailable",
          "Player unavailable",
          "Follow limit reached",
          "Name already taken",
          "Choose a player name",
          "Verify your email",
          "Invalid game code",
          "Invalid move",
          "Wait for your turn",
          "Stale game",
          "Game unavailable",
          "Invite unavailable",
          "Resume your existing game",
          "No completed game",
          "Action unavailable",
          "Waiting for opponent",
          "Unknown time control",
          "Sign in to match",
          "Daily game limit reached",
          "Already in this queue",
          "Please wait a minute",
          "Game service unavailable",
          "Invalid message",
          "Chat unavailable",
          "Ticket unavailable",
          "Please try again later",
        ].includes(message)
          ? message
          : "Request rejected",
      },
      400,
    );
  }
}
