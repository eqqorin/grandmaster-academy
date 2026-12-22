import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyWebhook, deliver } from './discord.mjs';

// Only injected mock fetchers. No configuration, network or real credentials.
const hook = {
  id: '1000000000000000001', type: 1, guild_id: '1583954488669245443',
  channel_id: '1584900519665864745', name: 'Academy Socials',
};
const base = 'https://discord.com/api/webhooks/' + hook.id + '/TEST_ONLY-123';
const message = { id: '1000000000000000002', channel_id: hook.channel_id, webhook_id: hook.id };
const posted = { state: 'posted', messageId: message.id };
const review = { state: 'review' };
const video = { source: 'youtube', url: 'https://www.youtube.com/watch?v=ab_CD-01234' };
const discussion = 'https://www.reddit.com/r/GrandmasterAcademy/comments/1abc9/';
const tiktok = 'https://www.tiktok.com/@eqqorin/video/7451234567890123456';
const facebook = 'https://www.facebook.com/61597943518795/';
const fail = () => { throw new Error('Simulated fetch error including ' + base); };

test('both supported webhook hosts require a bounded GET to the exact destination', async () => {
  for (const url of [base, base.replace('discord.com', 'discordapp.com')]) {
    const calls = [];
    const fetcher = async (...args) => { calls.push(args); return Response.json(hook); };
    assert.equal(await verifyWebhook(url, fetcher), true);
    assert.equal(calls.length, 1);
    const [endpoint, init] = calls[0];
    assert.equal(endpoint, url);
    assert.equal(init.method, 'GET');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal instanceof AbortSignal);
    assert.equal(init.body, undefined);
  }
});

test('reject invalid destinations before a request, including webhooks in arbitrary routes', async () => {
  let requests = 0;
  const fetcher = async () => { requests++; throw new Error('request forbidden'); };
  for (const url of [
    undefined, null, [base], base.replace('https:', 'http:'), base + '?thread_id=123',
    base + '#fragment', base + '\n', base + '/', base + '/messages',
    base.replace('discord.com', 'discord.com.example.org'), base.replace('discord.com', 'evil@discord.com'),
    base.replace('discord.com', 'discord.com:443'), base.replace(hook.id, 'ABC'),
    base.replace('/webhooks/', '/other/../webhooks/'), base.replace('TEST_ONLY-123', '..'),
    base.replace('TEST_ONLY-123', ''), base.replace('TEST_ONLY-123', '%2F'),
  ]) {
    await assert.rejects(verifyWebhook(url, fetcher), { message: 'Discord webhook verification failed' });
    assert.deepEqual(await deliver(url, video, fetcher), review);
  }
  assert.equal(requests, 0);
});

test('identity, name, type, guild, channel and JSON failures are sanitized', async () => {
  const badFetchers = [
    fail, async () => new Response(base, { status: 401 }), async () => new Response(base),
    ...[{ id: '2' }, { channel_id: '3' }, { guild_id: '4' }, { type: 2 },
      { name: 'Grandmaster Academy' }, { type: '1' }, { id: undefined }]
      .map(delta => async () => Response.json({ ...hook, ...delta })),
  ];
  for (const fetcher of badFetchers) {
    await assert.rejects(verifyWebhook(base, fetcher), err => {
      assert.equal(err.message, 'Discord webhook verification failed');
      assert.equal(err.cause, undefined);
      assert.ok(!err.stack.includes('TEST_ONLY'));
      return true;
    });
  }
});

test('all canonical SQL outputs yield one two-line post, no custom text or mentions', async () => {
  for (const [source, url, label] of [
    ['youtube', video.url, 'YouTube'],
    ['reddit', discussion, 'Reddit'],
    ['tiktok', tiktok, 'TikTok'],
    ['facebook', facebook + 'posts/7654', 'Facebook'],
    ['facebook', facebook + 'posts/pfbidA9b', 'Facebook'],
    ['facebook', facebook + 'videos/1099/', 'Facebook'],
    ['facebook', 'https://www.facebook.com/reel/1099/', 'Facebook'],
  ]) {
    const calls = [];
    const fetcher = async (...args) => { calls.push(args); return Response.json(message); };
    assert.deepEqual(await deliver(base, { source, url, title: '@everyone', content: '<@1>' }, fetcher), posted);
    assert.equal(calls.length, 1);
    const [endpoint, init] = calls[0];
    assert.equal(endpoint, base + '?wait=true');
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal instanceof AbortSignal);
    assert.equal(new Headers(init.headers).get('content-type'), 'application/json');
    const body = JSON.parse(init.body);
    const [line] = body.content.split('\n');
    assert.ok(line.includes(label));
    assert.match(line, /^\p{Extended_Pictographic}/u);
    assert.doesNotMatch(line, /@|<|https?:/);
    assert.deepEqual(body, { content: line + '\n' + url, allowed_mentions: { parse: [] } });
  }
});

test('noncanonical, wrong-author and unapproved links do not reach Discord', async () => {
  let requests = 0;
  const fetcher = async () => { requests++; return Response.json(message); };
  const examples = [
    ['x', 'https://x.com/example/status/123'], ['__proto__', video.url], ['reddit', video.url],
    ['youtube', video.url + '&si=abc'], ['youtube', video.url + '\n@everyone'],
    ['youtube', video.url + '\n'], ['youtube', video.url.slice(0, -1)],
    ['youtube', video.url.replace('.com', '.com@other.invalid')], ['youtube', [video.url]],
    ['reddit', discussion.replace('GrandmasterAcademy', 'other')], ['reddit', discussion + 'title/'],
    ['tiktok', tiktok.replace('@eqqorin', '@someone')], ['tiktok', tiktok + '/'],
    ['facebook', facebook + 'posts/pfbid'], ['facebook', facebook + 'posts/0'],
    ['facebook', facebook.replace('61597943518795', '55555') + 'posts/1234'],
    ['facebook', facebook + 'videos/1099'], ['facebook', 'https://www.facebook.com/reel/1099/edit'],
  ];
  for (const [source, url] of examples) assert.deepEqual(await deliver(base, { source, url }, fetcher), review);
  assert.deepEqual(await deliver(base, null, fetcher), review);
  assert.equal(requests, 0);
});

test('429 is the only retry, rounding rate limits up and using a safe fallback', async () => {
  for (const [body, headers, seconds] of [
    ['{"retry_after":2.14}', {}, 3],
    ['{"retry_after":0}', {}, 1],
    ['{"retry_after":"1.5"}', { 'Retry-After': '4.1' }, 5],
    ['limited', { 'X-RateLimit-Reset-After': '10.2' }, 11],
    ['{"retry_after":-1}', {}, 60],
    ['limited', {}, 60],
  ]) {
    const result = await deliver(base, video, async () => new Response(body, { status: 429, headers }));
    assert.deepEqual(result, { state: 'retry', retrySeconds: seconds });
  }
});

test('ambiguous or mismatched confirmation stays under review with no second send', async () => {
  for (const fetcher of [
    fail, async () => new Response('not JSON'),
    ...[204, 301, 400, 401, 404, 500, 503].map(status => async () => new Response(null, { status })),
    ...[{ id: 123 }, { id: '' }, { id: base }, { id: undefined }, { channel_id: undefined },
      { channel_id: '777' }, { webhook_id: '123' }].map(patch => async () => Response.json({ ...message, ...patch })),
  ]) {
    let calls = 0;
    assert.deepEqual(await deliver(base, video, async () => { calls++; return fetcher(); }), review);
    assert.equal(calls, 1);
  }
});
