// Consume the fragment before loading the application. Keep the pass in this
// tab's memory only. It never enters a query string or a player session.
(() => {
  const path = location.pathname;
  const closed = location.search === "?closed";
  let pass = location.hash.slice(1);
  if (location.hash || location.search) history.replaceState(null, "", path);
  if (window.top !== window.self || !/^[a-f0-9]{64}$/.test(pass)) pass = "";
  // Reopening an invitation in the same tab may be a same-document navigation.
  window.addEventListener("hashchange", () => location.reload());
  document.addEventListener("DOMContentLoaded", async () => {
    try {
      const { enter } = await import("./app.js?v=145");
      enter(pass, closed);
    } catch {
      document.getElementById("gateMsg134").textContent =
        "The preview could not load. Check your connection and reopen the invitation.";
    } finally {
      pass = "";
    }
  }, {once:true});
})();
