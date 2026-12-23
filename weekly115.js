// Compatibility for cached clients that still import this module.
export function mountWeekly115(root) {
  root.replaceChildren();
  const open=document.createElement("button");
  open.type="button";
  open.textContent="Play Academy Tactics Trial";
  open.onclick=()=>{root.closest("dialog")?.close();window.page("rush")};
  root.append(open);
}
export function playCup117(){window.page("rush")}
