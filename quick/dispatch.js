// Runs before the guest page. Keep callback data in its original query or fragment.
;(() => {
  // Read the navigation type before replacing this document with the member shell.
  if (
    !location.hash &&
    ['?account=1', '?go=settings'].includes(location.search) &&
    performance.getEntriesByType('navigation')[0]?.type === 'reload'
  )
    history.replaceState(history.state, '', location.pathname)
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
    const resume =
      member &&
      !location.search &&
      !location.hash &&
      performance.getEntriesByType('navigation')[0]?.type === 'reload'
    location.replace('/academy-shell.html' + (resume ? '?resume337=1' : location.search + location.hash))
    return
  }
  if (params.has('utm_content')) import('/video228.js').catch(() => {})
  if ('serviceWorker' in navigator)
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {})
})()

// Keep the public lesson shortcut local to this tab. No game, account or URL parameters.
window.addEventListener('pageshow', () => {
  const link = document.getElementById('learnFirst349')
  if (!link || window.quickLeaving) return
  try {
    const path = sessionStorage.getItem('gm-last-reading349:guest') || ''
    const recent = /^\/(lessons|study-room)\/[a-z0-9-]+\/$/.test(path)
    link.href = recent ? path : '/beginner-chess-lessons/'
    link.textContent = recent ? 'Reopen last lesson' : 'New to chess? Start here'
  } catch { /* The first lesson is always available. */ }
})
