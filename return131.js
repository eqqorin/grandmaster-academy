// Discard obsolete provider callbacks. They never open an account panel,
// create state, or request a remote decision. Leave normal sign-in links alone.
(() => {
  const params=new URLSearchParams(location.search);
  if (params.getAll('verify').includes('adult')) history.replaceState(null,'',location.pathname);
})();

// A deliberate settings link still opens its panel. A refresh starts at
// Home so the signed-in lobby can restore the current tab's live match.
if (!location.hash && ["?account=1", "?go=settings"].includes(location.search) &&
    globalThis.performance?.getEntriesByType?.("navigation")?.[0]?.type === "reload") {
  history.replaceState(history.state, "", location.pathname);
}
