// Server-side adapter. The webhook URL is a credential. Never log it, upstream
// errors or Discord responses. Restrict delivery to this server and channel.
const guild = '1583954488669245443';
const channel = '1584900519665864745';
const webhookPattern = /^https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\/([1-9][0-9]{0,19})\/[A-Za-z0-9_-]{1,256}$/;

// Accept only the exact canonical OUTPUT of academy.feed_link138 in link.sql.
// Public visibility and authorship must already be confirmed at ingestion.
const sources = new Map([
  ['youtube', {
    line: '▶️ New video on YouTube',
    match: /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/,
  }],
  ['reddit', {
    line: '💬 New discussion on Reddit',
    match: /^https:\/\/www\.reddit\.com\/r\/GrandmasterAcademy\/comments\/[a-z0-9]{1,16}\/$/,
  }],
  ['tiktok', {
    line: '🎬 New video on TikTok',
    match: /^https:\/\/www\.tiktok\.com\/@eqqorin\/video\/[1-9][0-9]{0,23}$/,
  }],
  ['facebook', {
    line: '📣 New post on Facebook',
    match: /^https:\/\/www\.facebook\.com\/(?:61597943518795\/posts\/(?:[1-9][0-9]{0,23}|pfbid[A-Za-z0-9]{1,180})|(?:reel|61597943518795\/videos)\/[1-9][0-9]{0,23}\/)$/,
  }],
]);

function webhookId(url) {
  return typeof url === 'string' && webhookPattern.exec(url)?.[1];
}

function options(method) {
  return { method, redirect: 'error', signal: AbortSignal.timeout(6000) };
}

export async function verifyWebhook(url, fetcher = fetch) {
  try {
    const id = webhookId(url);
    if (id) {
      const response = await fetcher(url, options('GET'));
      if (response.status === 200) {
        const hook = await response.json();
        if (hook.id === id && hook.type === 1 && hook.name === 'Academy Socials'
          && hook.guild_id === guild && hook.channel_id === channel) return true;
      }
    }
  } catch {
    // A fetch error can include the full credential-bearing URL.
  }
  throw new Error('Discord webhook verification failed');
}

async function rateLimitSeconds(response) {
  // Discord returns seconds, possibly fractional. Prefer the longest wait.
  let body;
  try { body = await response.json(); } catch { /* Header or fallback. */ }
  const waits = [body?.retry_after, response.headers?.get('retry-after'),
    response.headers?.get('x-ratelimit-reset-after')]
    .filter(v => typeof v === 'number' || (typeof v === 'string' && /^\d+(\.\d+)?$/.test(v)))
    .map(Number).filter(s => Number.isFinite(s) && s >= 0);
  return waits.length ? Math.max(1, Math.ceil(Math.max(...waits))) : 60;
}

// Verify once immediately before the batch. Do not retry an uncertain POST:
// Discord may have accepted it even if its confirmation never reached us.
export async function deliver(url, row, fetcher = fetch) {
  try {
    const id = webhookId(url);
    const { source, url: link } = row;
    const platform = sources.get(source);
    if (!id || !platform || typeof link !== 'string' || !platform.match.test(link)) {
      return { state: 'review' };
    }
    const response = await fetcher(url + '?wait=true', {
      ...options('POST'),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: platform.line + '\n' + link,
        allowed_mentions: { parse: [] },
      }),
    });
    if (response.status === 429) {
      return { state: 'retry', retrySeconds: await rateLimitSeconds(response) };
    }
    if (response.status === 200) {
      const message = await response.json();
      if (typeof message.id === 'string' && /^[1-9][0-9]{0,19}$/.test(message.id)
        && message.channel_id === channel
        && (message.webhook_id === undefined || message.webhook_id === id)) {
        return { state: 'posted', messageId: message.id };
      }
    }
  } catch {
    // No raw Discord errors or post data escape the adapter.
  }
  return { state: 'review' };
}
