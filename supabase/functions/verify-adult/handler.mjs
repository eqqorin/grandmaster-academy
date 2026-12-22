const API = "https://verification.didit.me/v3/";
const HOME = "https://gmacademy.app";
const CALLBACK = HOME + "/?verify=adult";
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const uuid = value => typeof value === "string" && UUID.test(value);
const verified = { verified: true, status: "verified" };
const denied = status => ({ verified: false, status });
const pending = ["Not Started", "In Progress", "Awaiting User", "In Review", "Resubmitted"];
const required = ["ID_VERIFICATION", "LIVENESS", "FACE_MATCH"];

// The browser sends one small action, never an upload. Limit chunked bodies too.
async function readAction(req) {
  if (!req.body || Number(req.headers.get("content-length")) > 256) return null;
  const bytes = new Uint8Array(256);
  let size = 0;
  for await (const chunk of req.body) {
    if (size + chunk.length > bytes.length) return null;
    bytes.set(chunk, size);
    size += chunk.length;
  }
  const body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)));
  return body && Object.keys(body).length === 1 && ["start", "check", "status"].includes(body.action)
    ? body.action : null;
}

function validDay(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

function approvedOne(results) {
  return Array.isArray(results) && results.length === 1 && results[0]?.status === "Approved"
    ? results[0] : null;
}

// Evaluate the live Didit decision in memory. Do not store or return its contents.
function isAdult(decision, today) {
  const id = approvedOne(decision.id_verifications);
  const live = approvedOne(decision.liveness_checks);
  const match = approvedOne(decision.face_matches);
  const consent = decision.biometric_consent;
  if (!id || !live || !match || decision.status_override != null ||
      consent?.status !== "given" || consent.trigger !== "forced" || consent.required !== true ||
      id.verification_method !== "document" || id.assurance !== "documentary" ||
      !["Passport", "Identity Card", "Driver's License", "Residence Permit"].includes(id.document_type) ||
      !validDay(id.expiration_date) || id.expiration_date < today ||
      !validDay(id.date_of_birth) || !Number.isInteger(id.age) || id.age < 18 ||
      live.method !== "PASSIVE" || match.source_image_session_id !== null) return false;
  // Compare full UTC dates rather than rounding the elapsed number of days.
  const dob = id.date_of_birth;
  const years = Number(today.slice(0, 4)) - Number(dob.slice(0, 4));
  const age = years - Number(today.slice(5) < dob.slice(5));
  // Extraction and polling may straddle midnight or a birthday.
  return age >= 18 && Math.abs(age - id.age) <= 1;
}

function configuration(env) {
  if (env("DIDIT_LIVE_ENABLED") !== "true" || env("DIDIT_FREE_ONLY_CONFIRMED") !== "true") return null;
  const key = env("DIDIT_API_KEY")?.trim();
  const workflow = env("DIDIT_WORKFLOW_ID");
  const url = env("SUPABASE_URL");
  const named = name => JSON.parse(env(name) || "{}")?.default;
  const publishable = named("SUPABASE_PUBLISHABLE_KEYS") || env("SUPABASE_ANON_KEY");
  const secret = named("SUPABASE_SECRET_KEYS") || env("SUPABASE_SERVICE_ROLE_KEY");
  if (!key || !uuid(workflow) || !url || !publishable || !secret) return null;
  const base = new URL(url);
  if (base.protocol !== "https:") return null;
  return { key, workflow, base: base.origin, publishable, secret };
}

export function createHandler(env, send = fetch, now = Date.now) {
  async function request(url, headers, body) {
    const response = await send(url, {
      method: body ? "POST" : "GET",
      headers: body ? { ...headers, "Content-Type": "application/json" } : headers,
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error("Unavailable");
    return response.json();
  }

  return async function handle(req) {
    const origin = req.headers.get("origin");
    const headers = {
      "Cache-Control": "no-store", "Vary": "Origin",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
    };
    const reply = (value, status = 200) => Response.json(value, { headers, status });
    const error = (code, status) => reply({ error: code }, status);
    const unavailable = () => error("unavailable", 503);
    if (origin && origin !== HOME && origin !== "https://www.gmacademy.app") return error("unauthorized", 403);
    headers["Access-Control-Allow-Origin"] = origin || HOME;
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
    let action = "status";
    if (req.method === "POST") {
      action = await readAction(req).catch(() => null);
      if (!action) return error("invalid_request", 400);
    } else if (req.method !== "GET") return error("invalid_request", 405);

    try {
      const config = configuration(env);
      if (action === "status") return reply({ configured: !!config });
      if (!config) return unavailable();
      const { key, workflow, base, publishable, secret } = config;
      const authorization = req.headers.get("authorization");
      if (!/^Bearer \S+$/i.test(authorization || "")) return error("unauthorized", 401);
      // Auth verifies the caller. No user, session, callback or decision inputs from the browser.
      const user = await request(base + "/auth/v1/user", { apikey: publishable, authorization }).catch(() => null);
      if (!uuid(user?.id) || user.role !== "authenticated" || user.is_anonymous !== false ||
          !Number.isFinite(Date.parse(user.email_confirmed_at)))
        return error("unauthorized", 401);
      const service = { apikey: secret };
      if (!secret.startsWith("sb_secret_")) service.authorization = "Bearer " + secret;
      const rpc = (name, args) => request(base + "/rest/v1/rpc/academy_id_" + name + "131",
        service, { p_user: user.id, ...args });
      const didit = (path, body) => {
        const auth = { "x-api-key": key };
        if (body) auth["Idempotency-Key"] = body.vendor_data;
        return request(API + path, auth, body);
      };
      async function decision(session, reference) {
        if (!uuid(session) || !uuid(reference)) throw new Error("Missing session");
        const d = await didit("session/" + session + "/decision/");
        if (d.environment !== "live" || d.session_kind !== "user" || d.shared_from_session != null ||
            d.workflow_id !== workflow || d.session_id !== session || d.vendor_data !== reference ||
            !Array.isArray(d.features) || new Set(d.features).size !== d.features.length ||
            !required.every(name => d.features.includes(name)) ||
            !d.features.every(name => required.includes(name) || name === "IP_ANALYSIS"))
          throw new Error("Session unavailable");
        return d;
      }

      if (action === "start") {
        // Reserve before contacting Didit. The database serializes both usage caps.
        const reservation = await rpc("begin", { p_provider: "didit" });
        if (reservation.ok !== true) {
          if (reservation.error === "verified") return reply(verified);
          if (reservation.error === "slow") return error("rate_limited", 429);
          if (reservation.error === "quota") return error("quota", 429);
          return unavailable();
        }
        const reference = reservation.reference;
        if (!uuid(reference)) return unavailable();
        // The balance combines paid and free credit. Also require the operator's
        // dedicated free-only account confirmation in configuration().
        const funds = await didit("billing/balance/");
        if (funds.auto_refill_enabled !== false || funds.agent_top_up?.enabled !== false ||
            typeof funds.balance !== "string" || !/^\d{1,2}(?:\.\d{1,4})?$/.test(funds.balance) ||
            Number(funds.balance) < 0.33 || Number(funds.balance) > 10) return unavailable();
        const session = await didit("session/", {
          workflow_id: workflow, vendor_data: reference, callback: CALLBACK,
          callback_method: "initiator", session_expiration_time: 86400
        });
        const link = typeof session.url === "string" &&
          /^https:\/\/verify\.didit\.me\/(?:[a-zA-Z-]+\/)?session\/([\w-]+)\/?$/.exec(session.url);
        if (!link || link[1] !== session.session_token ||
            (session.callback != null && session.callback !== CALLBACK) ||
            session.workflow_id !== workflow || session.vendor_data !== reference ||
            session.status !== "Not Started" || (session.environment != null && session.environment !== "live"))
          return unavailable();
        // Create responses may omit environment. Verify it before sharing the link.
        const initial = await decision(session.session_id, reference);
        if (initial.status !== "Not Started") return unavailable();
        const bound = await rpc("bind", { p_reference: reference, p_session: session.session_id });
        return bound.ok === true ? reply({ url: session.url }) : unavailable();
      }

      const record = await rpc("get");
      if (record.status === "none") return reply(denied("none"));
      if (["failed", "revoked"].includes(record.status)) return reply(denied("declined"));
      if (record.status === "expired") return reply(denied("expired"));
      if (!["verified", "pending"].includes(record.status) || record.provider !== "didit") return unavailable();
      if (!(Date.parse(record.expires) > now())) return reply(denied("expired"));
      if (record.status === "pending" && !record.session) return reply(denied("none"));
      if (!uuid(record.session) || !uuid(record.reference)) return unavailable();
      if (record.status === "verified") return reply(verified);
      const report = await decision(record.session, record.reference);
      if (pending.includes(report.status)) return reply(denied("pending"));
      if (!["Approved", "Declined", "Abandoned", "Expired", "Kyc Expired"].includes(report.status))
        return unavailable();
      const accept = report.status === "Approved" && isAdult(report, new Date(now()).toISOString().slice(0, 10));
      const finished = await rpc("finish", {
        p_reference: record.reference, p_session: record.session, p_status: accept ? "verified" : "failed"
      });
      if (finished.ok !== true) return unavailable();
      if (accept) return reply(verified);
      return reply(denied(report.status.endsWith("Expired") ? "expired" : "declined"));
    } catch {
      // Never log third-party errors, documents, identifiers, credentials or user data.
      return action === "status" ? reply({ configured: false }) : unavailable();
    }
  };
}
