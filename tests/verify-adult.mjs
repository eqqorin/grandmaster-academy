import { test } from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../supabase/functions/verify-adult/handler.mjs";

const uid = "10000000-0000-4000-a000-000000000001";
const ref = "20000000-0000-4000-a000-000000000002";
const sid = "30000000-0000-4000-a000-000000000003";
const workflow = "40000000-0000-4000-a000-000000000004";
const base = "https://test.invalid";
const hosted = "https://verify.didit.me/en/session/Example_4";
const didit = "https://verification.didit.me/v3/";
const ready = { verified: true, status: "verified" };
const blocked = { verified: false, status: "declined" };
const unavailable = { error: "unavailable" };

function setup() {
  const env = {
    SUPABASE_URL: base, SUPABASE_PUBLISHABLE_KEYS: '{"default":"public-test"}',
    SUPABASE_SECRET_KEYS: '{"default":"sb_secret_mock"}', DIDIT_API_KEY: "provider-test",
    DIDIT_WORKFLOW_ID: workflow, DIDIT_LIVE_ENABLED: "true", DIDIT_FREE_ONLY_CONFIRMED: "true"
  };
  const session = {
    workflow_id: workflow, vendor_data: ref, session_id: sid, url: hosted, status: "Not Started",
    session_token: "Example_4", callback: "https://gmacademy.app/?verify=adult"
  };
  const data = {
    user: { id: uid, is_anonymous: false, role: "authenticated", email: "private@example.invalid",
      email_confirmed_at: "2026-12-10T00:00:00Z" },
    begin: { ok: true, reference: ref }, bind: { ok: true }, finish: { ok: true },
    get: { status: "pending", provider: "didit", session: sid, reference: ref, expires: "2026-12-23T01:00:00Z" },
    funds: { balance: "10.0000", auto_refill_enabled: false, agent_top_up: { enabled: false } },
    session,
    report: {
      ...session, session_kind: "user", environment: "live", status: "Approved",
      features: ["ID_VERIFICATION", "LIVENESS", "FACE_MATCH", "IP_ANALYSIS"],
      biometric_consent: { required: true, status: "given", trigger: "forced" },
      id_verifications: [{
        status: "Approved", document_type: "Passport", verification_method: "document", assurance: "documentary",
        date_of_birth: "2008-12-22", age: 18, expiration_date: "2031-09-12", first_name: "Private",
        document_number: "confidential", front_image: "https://media.invalid/image"
      }],
      face_matches: [{ status: "Approved", source_image_session_id: null }],
      liveness_checks: [{ status: "Approved", method: "PASSIVE" }]
    }
  };
  const calls = [];
  const send = async (url, options) => {
    const rpc = url.match(/^https:\/\/test\.invalid\/rest\/v1\/rpc\/academy_id_(begin|bind|get|finish)131$/);
    const step = rpc?.[1] ?? ({
      [base + "/auth/v1/user"]: "user", [didit + "billing/balance/"]: "funds",
      [didit + "session/"]: "session", [didit + "session/" + sid + "/decision/"]: "report"
    })[url];
    const body = options.body && JSON.parse(options.body);
    calls.push({ step, body, headers: options.headers, method: options.method, redirect: options.redirect });
    if (!step || data[step] instanceof Error) throw new Error("private provider error");
    if (data[step] instanceof Response) return data[step];
    return Response.json(data[step]);
  };
  const handler = createHandler(key => env[key], send, () => Date.parse("2026-12-22T01:00:00Z"));
  async function run(action = "check", status = 200, { auth = "Bearer user-token", origin = "https://gmacademy.app",
    method = "POST", query = "", raw } = {}) {
    const response = await handler(new Request(base + "/functions/v1/verify-adult" + query, {
      method, headers: { origin, authorization: auth, "Content-Type": "application/json" },
      body: method === "POST" ? raw ?? JSON.stringify(typeof action === "string" ? { action } : action) : undefined
    }));
    assert.equal(response.status, status);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    if (status === 204) return;
    return response.json();
  }
  return { env, data, calls, run };
}

test("public capability checks never contact Auth or Didit and fail closed by default", async () => {
  const { run, env, calls } = setup();
  assert.deepEqual(await run("status", 200, { auth: "", method: "GET" }), { configured: true });
  await run("status", 204, { method: "OPTIONS" });
  for (const name of Object.keys(env)) {
    const previous = env[name];
    delete env[name];
    assert.deepEqual(await run("status"), { configured: false });
    assert.deepEqual(await run("start", 503), unavailable);
    assert.deepEqual(await run("check", 503), unavailable);
    env[name] = previous;
  }
  assert.equal(calls.length, 0);
});

test("only an authenticated player can act, with no client-supplied identity or decision", async () => {
  const { run, calls, data } = setup();
  await run("check", 401, { auth: "" });
  await run("start", 403, { origin: "https://untrusted.invalid" });
  await run({ action: "check", session: sid, status: "Approved" }, 400);
  await run({ action: "start", user: uid }, 400);
  assert.equal(calls.length, 0);
  for (const bad of [{ is_anonymous: true }, { role: "service_role" }, { id: null }, { email_confirmed_at: null }]) {
    const user = data.user;
    data.user = { ...user, ...bad };
    await run("start", 401);
    data.user = user;
  }
  data.user = new Response("invalid session", { status: 401 });
  await run("check", 401);
  assert.ok(calls.every(c => c.step === "user"));
});

test("malformed, oversized and empty requests do not start work", async () => {
  const { run, calls } = setup();
  for (const raw of ["", "null", "{", "{}", " ".repeat(300) + '{"action":"start"}']) {
    assert.deepEqual(await run("start", 400, { raw }), { error: "invalid_request" });
  }
  assert.equal(calls.length, 0);
});

test("a reserved, bound, live hosted session is the only redirect", async () => {
  const { run, calls, data } = setup();
  data.report.status = "Not Started";
  assert.deepEqual(await run("start"), { url: hosted });
  assert.deepEqual(calls.map(c => c.step), ["user", "begin", "funds", "session", "report", "bind"]);
  assert.ok(calls.every(c => c.redirect === "error"));
  const [user, begin, funds, create, report, bind] = calls;
  assert.deepEqual(user.headers, { apikey: "public-test", authorization: "Bearer user-token" });
  assert.deepEqual(begin.body, { p_user: uid, p_provider: "didit" });
  assert.equal(begin.headers.apikey, "sb_secret_mock");
  assert.equal(begin.headers.authorization, undefined);
  assert.deepEqual(funds.headers, { "x-api-key": "provider-test" });
  assert.deepEqual(create.body, { vendor_data: ref, workflow_id: workflow,
    callback: "https://gmacademy.app/?verify=adult", callback_method: "initiator", session_expiration_time: 86400 });
  assert.equal(create.headers["Idempotency-Key"], ref);
  assert.equal(report.method, "GET");
  assert.deepEqual(bind.body, { p_user: uid, p_reference: ref, p_session: sid });
});

test("quotas, unsafe billing and provider errors prevent redirects", async () => {
  for (const error of ["slow", "quota", "unavailable", "verified"]) {
    const { run, calls, data } = setup();
    data.begin = { ok: false, error };
    await run("start", error === "verified" ? 200 : error === "unavailable" ? 503 : 429);
    assert.deepEqual(calls.map(c => c.step), ["user", "begin"]);
  }
  for (const patch of [{ balance: "0.32" }, { balance: "11.00" }, { balance: null },
    { auto_refill_enabled: true }, { agent_top_up: { enabled: true } }, { agent_top_up: null }]) {
    const { run, calls, data } = setup();
    Object.assign(data.funds, patch);
    assert.deepEqual(await run("start", 503), unavailable);
    assert.equal(calls.at(-1).step, "funds");
  }
  for (const change of [d => d.session.url = "https://verify.didit.me.evil.invalid/session/abc",
    d => d.session.session_token = "other-session", d => d.session.callback = "https://other.invalid/",
    d => d.report.features.push("ID_VERIFICATION"),
    d => d.session.vendor_data = sid, d => d.session.environment = "sandbox", d => d.bind.ok = false,
    d => d.report.environment = "sandbox", d => d.session = new Error(), d => d.report.features.push("PHONE")]) {
    const { run, data } = setup();
    data.report.status = "Not Started";
    change(data);
    assert.deepEqual(await run("start", 503), unavailable);
  }
});

test("approval on the eighteenth birthday writes only the binding and result", async () => {
  const { run, calls } = setup();
  assert.deepEqual(await run("check", 200, { query: "?status=Declined&verificationSessionId=forged" }), ready);
  assert.deepEqual(calls.map(c => c.step), ["user", "get", "report", "finish"]);
  assert.deepEqual(calls[1].body, { p_user: uid });
  assert.deepEqual(calls[3].body, { p_user: uid, p_reference: ref, p_session: sid, p_status: "verified" });
  assert.doesNotMatch(JSON.stringify(calls), /private|confidential|2008|media\.invalid/i);
});

test("missing, expired, revoked or pending evidence never grants access", async () => {
  for (const status of ["none", "failed", "revoked", "expired", "verified"]) {
    const { run, data, calls } = setup();
    data.get.status = status;
    assert.equal((await run()).verified, status === "verified");
    assert.equal(calls.at(-1).step, "get");
  }
  for (const status of ["pending", "verified"]) {
    const { run, data, calls } = setup();
    data.get.status = status;
    data.get.expires = "2026-12-22T01:00:00Z";
    assert.deepEqual(await run(), { verified: false, status: "expired" });
    assert.equal(calls.at(-1).step, "get");
  }
  const missing = setup();
  missing.data.get.session = null;
  assert.deepEqual(await missing.run(), { verified: false, status: "none" });
  missing.data.get.status = "verified";
  assert.deepEqual(await missing.run("check", 503), unavailable);
  for (const status of ["Not Started", "In Progress", "In Review", "Awaiting User", "Resubmitted"]) {
    const { run, data, calls } = setup();
    data.report.status = status;
    assert.deepEqual(await run("check", 200, { query: "?status=Approved" }), { verified: false, status: "pending" });
    assert.equal(calls.at(-1).step, "report");
  }
});

test("strictly bind live user, workflow, session and random reference, including race failures", async () => {
  for (const patch of [{ session_id: ref }, { workflow_id: sid }, { vendor_data: uid },
    { session_kind: "business" }, { environment: "sandbox" }, { environment: null },
    { shared_from_session: uid }, { status: "Unknown" }, { features: ["ID_VERIFICATION"] }]) {
    const { run, calls, data } = setup();
    Object.assign(data.report, patch);
    assert.deepEqual(await run("check", 503), unavailable);
    assert.equal(calls.at(-1).step, "report");
  }
  const { run, data } = setup();
  data.finish = { ok: false };
  assert.deepEqual(await run("check", 503), unavailable);
  data.report = new Response("private provider error", { status: 502 });
  assert.deepEqual(await run("check", 503), unavailable);
});

test("reject children, expired or unverifiable IDs, missing consent or incomplete biometric comparisons", async () => {
  const idChanges = [
    { date_of_birth: "2008-12-23" }, { date_of_birth: "2007-02-29" }, { date_of_birth: null },
    { age: 17 }, { age: 45 }, { age: null }, { expiration_date: "2026-12-21" }, { expiration_date: "2027-13-31" },
    { verification_method: "id_lookup" }, { assurance: "data_match" }, { document_type: "Other" },
    { status: "In Review" }
  ];
  for (const change of [
    ...idChanges.map(patch => d => Object.assign(d.id_verifications[0], patch)),
    d => d.status = "Declined", d => d.status_override = {}, d => d.biometric_consent = null,
    d => d.biometric_consent.status = "pending", d => d.id_verifications = [],
    d => d.id_verifications.push(d.id_verifications[0]), d => d.liveness_checks = null,
    d => d.liveness_checks[0].status = "Declined", d => d.face_matches = [],
    d => d.face_matches[0].status = "In Review", d => d.face_matches[0].source_image_session_id = uid,
    d => delete d.face_matches[0].source_image_session_id
  ]) {
    const { run, data, calls } = setup();
    change(data.report);
    assert.deepEqual(await run(), blocked);
    assert.equal(calls.at(-1).body.p_status, "failed");
  }
});
