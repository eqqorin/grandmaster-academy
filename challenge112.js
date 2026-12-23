import { rpc } from "./gallery.js?v=123";
import { signedIn } from "./account.js?v=220";
import { formatClock, pool } from "./clocks.js?v=94";

const clocks = [[60,0], [180,0], [180,2], [300,0], [600,0], [900,10]];

function make(root, tag, text = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  root.append(node);
  return node;
}

// Check availability before consuming an invitation attempt. The server checks
// again and reserves both the recipient and the selected clock atomically.
export function challenge112(handle) {
  if (typeof handle !== "string" || !/^[A-Za-z][A-Za-z0-9_]{2,19}$/.test(handle) ||
      !signedIn() || window.inMatch || (globalThis.academyViews ?? document).getElementById("challenge112")) {
    return Promise.resolve(false);
  }
  const dialog = make(document.body,"dialog");
  dialog.id = "challenge112";
  dialog.setAttribute("aria-labelledby","challengeTitle112");
  dialog.setAttribute("aria-describedby","challengeNote112");
  const head = make(dialog,"div");
  make(head,"small","Private game · Unrated");
  make(head,"h2","Challenge " + handle).id = "challengeTitle112";
  const close = make(head,"button","×");
  close.type = "button";
  close.setAttribute("aria-label","Close challenge");
  const picker = make(dialog,"fieldset");
  make(picker,"legend","Choose a clock");
  const grid = make(picker,"div");
  const explainer = make(dialog,"p");
  const status = make(dialog,"p");
  status.id = "challengeNote112";
  status.setAttribute("role","status");
  const action = make(dialog,"button");
  action.type = "button";
  action.id = "sendChallenge112";
  let selected = clocks[4], sending = false, sent = false;

  function choose(pair) {
    selected = pair;
    const [seconds, inc] = pair;
    for (const item of grid.children)
      item.setAttribute("aria-pressed",String(item.dataset.clock === seconds+"+"+inc));
    explainer.textContent = seconds / 60 + (seconds===60?" minute":" minutes") +
      " per player" + (inc ? " with " + inc + " seconds added per move." : ". No increment.");
  }
  for (const pair of clocks) {
    const [seconds, inc] = pair;
    const item = make(grid,"button");
    item.type = "button";
    item.dataset.clock = seconds+"+"+inc;
    item.setAttribute("aria-label",pool(seconds,inc)+" · "+formatClock(seconds,inc));
    make(item,"strong",seconds/60 + (inc ? " + " + inc : " min"));
    make(item,"span",pool(seconds,inc));
    item.onclick = () => choose(pair);
  }
  choose(selected);

  function show(note, label, handler) {
    status.textContent = note;
    action.textContent = label;
    action.disabled = !handler;
    action.onclick = handler || null;
  }
  const limited = () => show("Too many requests. Please try again later.","Close",dismiss);
  const unavailable = () => show(handle+" isn’t available for a direct challenge right now.","Check again",check);
  const failure = () => show("Couldn’t check availability. Check your connection and try again.","Try again",check);
  async function check() {
    show("Checking availability…","Send challenge");
    if (!navigator.onLine) return failure();
    try {
      const desk = await rpc("academy_match85",{task:"desk"});
      if (!dialog.open) return;
      if (desk?.error === "limit") return limited();
      if (!Array.isArray(desk?.available)) return failure();
      if (!desk.available.includes(handle)) return unavailable();
      show("Only "+handle+" can accept. The invite expires in 30 minutes.","Send challenge",send);
    } catch { failure(); }
  }
  function enter() {
    if (!dialog.open || !signedIn() || window.inMatch) return dismiss();
    dialog.close();
    // Play Online resumes the active reserved game and shows Cancel to the
    // sender. The other player sees the clock before accepting the invitation.
    window.page("online");
  }
  async function send() {
    if (sending || !dialog.open || !signedIn() || window.inMatch) return;
    if (!navigator.onLine) return failure();
    const [seconds,inc] = selected;
    sending = picker.disabled = close.disabled = true;
    show("Reserving the game for "+handle+"…","Sending…");
    try {
      const result = await rpc("academy_chat112",{op:"challenge",payload:{handle,seconds,inc}});
      if (!dialog.open) return;
      if (result?.error === "limit") return limited();
      if (result?.error === "active") return show("You already have a game or invitation waiting.","Open Play Online",enter);
      if (result?.error) return unavailable();
      if (!result?.id) throw Error("Challenge not confirmed");
      sent = true;
      enter();
    } catch {
      // A lost response can still mean the server accepted the request.
      show("Couldn’t confirm the invite. Check Play Online before sending another.","Open Play Online",enter);
    } finally {
      sending = picker.disabled = close.disabled = false;
    }
  }
  function dismiss() { dialog.close(); }
  close.onclick = dismiss;
  dialog.oncancel = event => { if (sending) event.preventDefault(); };
  return new Promise(resolve => {
    const events = ["identityChanged","liveStart","visit"];
    for (const event of events) window.addEventListener(event,dismiss);
    dialog.onclose = () => {
      for (const event of events) window.removeEventListener(event,dismiss);
      dialog.remove();
      resolve(sent);
    };
    dialog.showModal();
    check();
  });
}
