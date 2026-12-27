// The existing Academy auth and member router expects "/" as its callback path.
window.quickFromHome = location.search === '?join=1' || location.search === '?account=1'
// Preserve the original reload intent without carrying a game or account ID.
window.quickMemberReload = location.search === '?resume337=1' && !location.hash
history.replaceState(
  history.state,
  '',
  window.quickMemberReload ? '/' : '/' + location.search + location.hash
)
