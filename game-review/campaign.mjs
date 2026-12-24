// Carry only the reviewed organic-video vocabulary to same-site learning links.
// The existing video228 controller on home owns deduplication and the seven-day window.
export function campaign(params) {
  const platform = params.get('utm_source');
  const code = params.get('utm_content');
  if (!['youtube', 'tiktok'].includes(platform) ||
      params.get('utm_medium') !== 'organic_social' ||
      params.get('utm_campaign') !== 'academy_chess' ||
      !/^20\d{6}_(08_mate|12_tactic|16_elo|06_lesson)$/.test(code) ||
      (platform === 'tiktok' && code.endsWith('lesson'))) return null;
  return {utm_source:platform, utm_medium:'organic_social', utm_campaign:'academy_chess', utm_content:code};
}

if (typeof document !== 'undefined') {
  const tags = campaign(new URLSearchParams(location.search));
  if (tags) {
    const {enabled} = await import('../signals125.js?v=125');
    if (enabled()) {
      for (const a of document.querySelectorAll('a[href^="/"]:not([download])')) {
        const u = new URL(a.href);
        if (u.origin !== location.origin || !/^\/(game-review\/|study-room\/(candidates|scholars-mate-defense|attacked-queen|skewer-or-loose-piece|puzzle-sample|review)\/)?$/.test(u.pathname)) continue;
        for (const [name, value] of Object.entries(tags)) u.searchParams.set(name, value);
        a.href = u.href;
      }
    }
  }
}
