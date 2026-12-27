// Runs before the guest page. Keep callback data in its original query or fragment.
;(() => {
  const params = new URLSearchParams(location.search)
  const reserved = [
    'account',
    'join',
    'go',
    'play',
    'study',
    'puzzle',
    'lesson',
    'player',
    'friend',
    'pick',
    'daily',
    'rescue',
    'exhibition',
    'code',
    'error',
    'error_description',
    'access_token',
    'refresh_token',
    'token_hash',
    'type',
    'learning',
    'race',
    'invite',
  ]
  const fragment = location.hash.slice(1)
  const member = window.academyLocalProfile && window.academyLocalProfile !== 'guest'
  const callback = reserved.some((key) => params.has(key)) || fragment.includes('=')
  const lesson = /^(openings|middlegames|endgames|tactics|analysis|gm-[a-z-]+)$/.test(fragment)
  if (member || callback || lesson || params.has('ref')) {
    window.quickLeaving = true
    location.replace('/academy-shell.html' + location.search + location.hash)
    return
  }
  if (params.has('utm_content')) import('/video228.js').catch(() => {})
  if ('serviceWorker' in navigator)
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {})
})()
