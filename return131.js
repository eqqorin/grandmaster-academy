// Discard obsolete provider callbacks. They never open an account panel,
// create state, or request a remote decision. Leave normal sign-in links alone.
(() => {
  const params=new URLSearchParams(location.search);
  if (params.getAll('verify').includes('adult')) history.replaceState(null,'',location.pathname);
})();
