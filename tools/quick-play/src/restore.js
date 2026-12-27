// The existing Academy auth and member router expects "/" as its callback path.
history.replaceState(history.state, '', '/' + location.search + location.hash)
