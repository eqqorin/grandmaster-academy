import * as push from "npm:web-push@4.0.0";
import { handle } from "./delivery.mjs";

const host = Deno.env.get("SUPABASE_URL");
const credential = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
  JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;

async function rpc(op: string, payload: unknown) {
  if (!host || !credential) throw Error("configuration");
  const headers = new Headers({"Content-Type":"application/json",apikey:credential});
  if (!credential.startsWith("sb_secret_")) headers.set("Authorization","Bearer "+credential);
  const response = await fetch(host+"/rest/v1/rpc/academy_dispatch118", {
    method:"POST", headers, body:JSON.stringify({op,payload}),
    redirect:"error", signal:AbortSignal.timeout(6000)
  });
  if (!response.ok) throw Error("dispatch unavailable");
  return response.json();
}

Deno.serve((req: Request) => handle(req, push, rpc));
