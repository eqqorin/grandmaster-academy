// Keep the same arrival ramp and thresholds across gateway configurations.
// Build 334 qualification runs use the disposable CI stack. Keep production out of this matrix.
// Grandmaster Academy | k6 1.8.3 | single local generator, disposable accounts only.
// Default profile: 1 player, 1 write. PROFILE=load PLAYERS=100|500|1000.
// Staging: set LOAD_TARGET=staging, SUPABASE_URL, STAGING_PROJECT_REF, SUPABASE_PUBLISHABLE_KEY
// (or legacy SUPABASE_ANON_KEY) and PLAYERS_FILE. Supply these privately in the environment.
// PLAYERS_FILE is a JSON array of {"access_token":"short-lived signed-in test user JWT"}.
// Use dedicated, different, confirmed accounts with an academy_progress row and no
// concurrent activity. Use a disposable project. This writes history. Never use live sessions.
// k6 run --no-usage-report --address '' supabase-load-test.js
// The optional LOAD_TARGET=fixture mode only speaks to the bundled localhost adapter.
import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import encoding from 'k6/encoding';
import { SharedArray } from 'k6/data';
import { Counter, Rate } from 'k6/metrics';

const profile = __ENV.PROFILE || 'smoke';
const full = profile === 'load';
const count = full ? Number(__ENV.PLAYERS || 500) : 1;
if (full && ![100,500,1000].includes(count)) throw Error('PLAYERS must be 100, 500 or 1000');
const local = __ENV.LOAD_TARGET === 'fixture';
const stack = __ENV.LOAD_TARGET === 'local_stack';
const url = stack ? 'http://127.0.0.1:54321' : local ? 'http://127.0.0.1:57146' : (__ENV.SUPABASE_URL || '').replace(/\/$/, '');
const key = local ? __ENV.FIXTURE_KEY : (__ENV.SUPABASE_PUBLISHABLE_KEY || __ENV.SUPABASE_ANON_KEY);
const ref = __ENV.STAGING_PROJECT_REF || '';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

function requireValue(ok, reason) { if (!ok) throw new Error(reason); }
function claims(token) {
  try {
    const parts = token.split('.');
    if (parts.length === 3 && parts[2]) return JSON.parse(encoding.b64decode(parts[1], 'rawurl', 's')) || {};
  } catch (_) { /* Do not log credentials. Supabase validates the actual signatures. */ }
  throw new Error('Invalid token format in staging configuration.');
}
requireValue(full || profile === 'smoke', 'PROFILE must be smoke or load.');
if (local) {
  requireValue(/^fixture-[0-9a-f]{32}$/.test(key || ''), 'Use the bundled local runner for fixture mode.');
} else if (stack) {
  requireValue(__ENV.GITHUB_ACTIONS==='true' && key && __ENV.PLAYERS_FILE, 'Local stack requires disposable CI sessions');
} else {
  requireValue(__ENV.LOAD_TARGET === 'staging', 'Explicitly select an isolated LOAD_TARGET. No default host.');
  requireValue(/^[a-z0-9]{20}$/.test(ref) && ref !== 'oernkxmknkwxsiibtqbn' &&
    url === 'https://' + ref + '.supabase.co', 'A matching non-production staging project and URL are required.');
  requireValue(key && __ENV.PLAYERS_FILE, 'Missing staging publishable key or PLAYERS_FILE.');
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    const anon = claims(key);
    requireValue(anon.role === 'anon' && anon.ref === ref, 'Only the staging publishable or anon key is accepted.');
  }
}

const players = new SharedArray('academy-test-players', () => {
  if (local) return Array.from({ length: count }, (_, i) => ({
    id: '00000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'), token: 'fixture-' + (i + 1)
  }));
  const data = JSON.parse(open(__ENV.PLAYERS_FILE));
  const ids = new Set();
  requireValue(Array.isArray(data) && data.length >= count, 'Insufficient dedicated staging sessions.');
  return data.slice(0, count).map((item, i) => {
    const p = claims(item.access_token);
    requireValue((p.iss === url + '/auth/v1' || (stack && p.iss==='http://localhost:54321/auth/v1')) && p.role === 'authenticated' && !p.is_anonymous &&
      uuid.test(p.sub) && uuid.test(p.session_id) && !ids.has(p.sub) &&
      Number.isFinite(p.exp) && p.exp > Date.now() / 1000 + (full ? 300 : 60),
      'Wrong project, invalid, duplicate or expiring test user at index ' + i);
    ids.add(p.sub);
    return { id: p.sub, token: item.access_token };
  });
});

const threshold = ['p(95)<100', 'p(99)<500'];
const thresholds = {
  http_req_duration: threshold,
  http_req_failed: ['rate<0.01', { threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '15s' }],
  checks: ['rate==1'], successful_cycles: ['rate>0.99'],
  completed_players: ['count==' + count], pool_timeouts: ['count==0'],
};
for (const op of ['progress', 'puzzle_save', 'puzzle_pull']) {
  for (const suffix of (full ? ['', ',phase:hold'] : [''])) {
    const tags = '{op:' + op + suffix + '}';
    thresholds['http_req_duration' + tags] = threshold;
    thresholds['http_req_failed' + tags] = ['rate<0.01'];
    thresholds['http_reqs' + tags] = ['count>=' + count];
  }
}
if (full) {
  thresholds.hold_players = ['count==' + count];
  thresholds.hold_cycles = ['count>=' + count * 2];
  thresholds['http_req_duration{phase:hold}'] = threshold;
  thresholds['http_req_failed{phase:hold}'] = ['rate<0.01'];
}
export const options = {
  scenarios: { players: full ? {
    executor: 'ramping-vus', startVUs: 0,
    stages: [{ duration: '30s', target: 100 }, { duration: '1m', target: count },
      { duration: '1m', target: count }, { duration: '30s', target: 0 }],
    gracefulRampDown: '12s', gracefulStop: '12s'
  } : { executor: 'per-vu-iterations', vus: 1, iterations: 1, maxDuration: '25s' } },
  noConnectionReuse: false, noVUConnectionReuse: false, thresholds, maxRedirects: 0, summaryTimeUnit: 'ms',
  summaryTrendStats: ['avg', 'min', 'med', 'p(95)', 'p(99)', 'max', 'count'],
  systemTags: ['method', 'name', 'status', 'scenario', 'check', 'expected_response', 'error_code'],
};
const goodCycles = new Rate('successful_cycles');
const verified = new Counter('completed_players');
const atPeak = new Counter('hold_players');
const held = new Counter('hold_cycles');
const poolTimeouts = new Counter('pool_timeouts');
const rateLimits = new Counter('rate_limits');
const errors = new Counter('unexpected_responses');
const only200 = http.expectedStatuses(200);
const sync = '/rest/v1/rpc/academy_sync246';
let cursor = null, pending = null, counted = false, peakCounted = false;
export function setup() {
  return { run: 'k6-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12) };
}
function phase() {
  if (!full) return 'smoke';
  const t = Date.now() - exec.scenario.startTime;
  return t < 30000 ? 'warmup' : t < 90000 ? 'ramp' : t < 150000 ? 'hold' : 'cooldown';
}
function request(user, op, path, data, validate) {
  const params = {
    headers: { apikey: key, Authorization: 'Bearer ' + user.token, 'Content-Type': 'application/json',
      Accept: 'application/json', 'Cache-Control': 'no-store' },
    tags: { name: op, op, phase: phase() }, redirects: 0, timeout: '5s', responseCallback: only200
  };
  const res = data ? http.post(url + path, JSON.stringify(data), params) : http.get(url + path, params);
  let value = null;
  try { value = res.json(); } catch (_) { /* Empty or malformed responses are failures. */ }
  const code = value && value.code;
  poolTimeouts.add(code === 'PGRST003' || code === '53300' ? 1 : 0);
  rateLimits.add(res.status === 429 ? 1 : 0);
  if (res.status !== 200) {
    errors.add(1, { op, status: String(res.status) });
    return null;
  }
  const ok = check(value, { [op + ' response is correct']: v => !!v && validate(v) });
  return ok ? value : null;
}
function matches(r, puzzle) {
  const b = r && r.body;
  return !!(r && r.kind === 'puzzle' && Number.isSafeInteger(r.seq) && r.seq > cursor && b &&
    b.title === puzzle.title && b.time === puzzle.time && b.solved === true && b.fen === puzzle.fen &&
    Array.isArray(b.moves) && b.moves.length === 1 && b.moves[0] === puzzle.moves[0]);
}
function cycle(user, eventKey) {
  const before = phase();
  const row = request(user, 'progress', '/rest/v1/academy_progress?select=revision,modified,owner&owner=eq.' +
    user.id, null, r => Array.isArray(r) && r.length === 1 && r[0] && r[0].owner === user.id &&
    Number.isSafeInteger(r[0].revision) && r[0].revision > 0 && Number.isFinite(Date.parse(r[0].modified)));
  if (!row) return false;
  // Start after any previous smoke events. Do not write into a busy or large-history account.
  if (cursor === null) {
    const baseline = request(user, 'baseline', sync, { op:'pull', args:{ owner:user.id, after:0 } },
      v => Array.isArray(v.rows) && v.rows.length < 16 &&
        v.rows.every((r,i,a) => r && Number.isSafeInteger(r.seq) && r.seq > (i ? a[i-1].seq : 0)));
    if (!baseline) return false;
    cursor = baseline.rows.length ? baseline.rows[baseline.rows.length - 1].seq : 0;
  }
  // A failed request may have committed. Keep the last verified cursor and reconcile
  // only the one uncertain event. Never turn the prior failed cycle into a pass.
  if (pending) {
    const result = request(user, 'reconcile', sync, { op:'pull', args:{ owner:user.id, after:cursor } },
      v => Array.isArray(v.rows) && (v.rows.length === 0 ||
        (v.rows.length === 1 && matches(v.rows[0], pending))));
    if (!result) return false;
    if (result.rows.length) cursor = result.rows[0].seq;
    pending = null;
  }
  sleep(1);
  const puzzle = { title: eventKey, fen: '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1',
    moves: ['f7g7'], solved: true, time: Date.now() };
  pending = puzzle;
  const ack = request(user, 'puzzle_save', sync, { op:'puzzle', args:{ owner:user.id, key:eventKey, data:puzzle } },
    v => v.ack === eventKey);
  if (!ack) return false;
  // Retain the standalone progress read to keep the same request pressure as the baseline.
  const combined = __ENV.BATCH_POLL === '1';
  const pull = request(user, 'puzzle_pull', combined ? '/rest/v1/rpc/academy_poll330' : sync,
    combined ? {player:user.id,after_seq:cursor} : {op:'pull',args:{owner:user.id,after:cursor}},
    v => (!combined || (v.owner===user.id && v.after===cursor && v.progress &&
      v.progress.owner===user.id && v.progress.revision===row[0].revision &&
      Date.parse(v.progress.modified)===Date.parse(row[0].modified))) &&
      Array.isArray(v.rows) && v.rows.length===1 && matches(v.rows[0],puzzle));
  if (!pull) return false;
  pending = null;
  cursor = pull.rows[0].seq;
  if (!counted) { verified.add(1); counted = true; }
  if (before === 'hold' && phase() === 'hold' && exec.instance.vusActive === count) {
    held.add(1);
    if (!peakCounted) { atPeak.add(1); peakCounted = true; }
  }
  return true;
}
export default function ({run}) {
  const id = exec.vu.idInTest;
  const user = players[id - 1];
  requireValue(user, 'Single generator with the configured player count required.');
  const start = Date.now();
  let ok = false;
  try { ok = cycle(user, run + '-' + id + '-' + exec.vu.iterationInScenario); }
  finally {
    goodCycles.add(ok);
    sleep(ok ? 2 : Math.max(0.25, 3 - (Date.now() - start) / 1000));
  }
}
