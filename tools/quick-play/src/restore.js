// The existing Academy auth and member router expects "/" as its callback path.
window.quickFromHome = location.search === '?join=1' || location.search === '?account=1'
history.replaceState(history.state, '', '/' + location.search + location.hash)
