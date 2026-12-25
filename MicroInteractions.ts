// Mounted once by the signed-in shell. Delegation survives match control redraws.
type AudioHost = Window & { academySound?: { play?: (cue: string) => void } };
const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const running = new Map<Element, Animation>();
let lastCue = -Infinity;

function cue() {
  const now = performance.now();
  if (document.hidden || now - lastCue < 140) return;
  lastCue = now;
  try { (window as AudioHost).academySound?.play?.("interface"); }
  catch { /* Optional audio must never interrupt navigation. */ }
}

function enter(node: Element | null, slide = false) {
  if (!node || !motion.matches || document.hidden || !node.animate) return;
  running.get(node)?.cancel();
  const animation = node.animate([
    { opacity: .72, translate: slide ? "0 9px" : "0 0" },
    { opacity: 1, translate: "0 0" }
  ], { duration: slide ? 175 : 120, easing: "ease-out" });
  running.set(node, animation);
  animation.onfinish = animation.oncancel = () => {
    if (running.get(node) === animation) running.delete(node);
  };
}
motion.addEventListener("change", () => {
  if (!motion.matches) {
    running.forEach(animation => animation.cancel());
    running.clear();
  }
});

document.addEventListener("click", event => {
  if (!(event.target instanceof Element)) return;
  const control = event.target.closest(
    "button[data-page], button[data-route], .tabs71 button[data-shelf], #chatSummary, #match [role=tab], #gameActions button"
  );
  if (!control || control.matches(":disabled,[aria-disabled=true],.active,[aria-selected=true],[aria-pressed=true]")) return;
  const history = control.closest("#gameActions");
  const dialog = history && document.querySelector("#match dialog.moveSheet");
  if (history && (!dialog || dialog.hasAttribute("open"))) return;
  const trusted = event.isTrusted;
  // Wait for the app to commit selection or the native details toggle.
  requestAnimationFrame(() => {
    if (document.hidden) return;
    if (dialog) {
      if (!dialog.matches("[open]")) return;
      enter(dialog, true);
    } else if (control.id === "chatSummary") {
      if (!control.closest("details[open]")) return;
    } else {
      if (!control.matches(".active,[aria-selected=true],[aria-pressed=true]")) return;
      const id = control.getAttribute("aria-controls");
      if (id) enter(document.getElementById(id));
      else if (control.matches("[data-shelf],[data-route]")) enter(control);
    }
    if (trusted) cue();
  });
}, true);
