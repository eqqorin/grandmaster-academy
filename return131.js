// A provider redirect is just a cue to ask our server about the signed-in
// account. Never use a URL, a client flag or a pasted reference as evidence.
(() => {
  const p=new URLSearchParams(location.search);
  if(p.get("verify")!=="adult")return;
  history.replaceState(null,"",location.pathname+"?account=1");
  window.academyCheckReturn131=true;
})();
