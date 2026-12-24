// One invitation across public routes. Never transfer guest scores to a member.
(() => {
  const key = "gm-guest-invite-v1";
  let shown = false;
  window.inviteGuest230 = anchor => {
    if (!anchor?.isConnected || shown || window.academyLocalProfile !== "guest") return;
    try {
      if (sessionStorage.getItem(key) || localStorage.getItem(key)) return;
    } catch {}
    const card = document.createElement("aside");
    card.id = "invite230";
    card.lang = "en";
    card.dir = "ltr";
    card.setAttribute("aria-label", "Start tracking your progress");
    card.setAttribute("aria-live", "polite");
    anchor.after(card);
    const link = document.createElement("a");
    link.href = "/?join=1";
    link.textContent = "Create a free account";
    const close = document.createElement("button");
    close.type = "button";
    close.setAttribute("aria-label", "Dismiss account invitation");
    close.textContent = "×";
    close.onclick = () => card.remove();
    const copy = document.createElement("span");
    copy.append(link, " for personalized training and Academy Honors. Tracking begins after signup. Guest scores stay separate.");
    card.append(copy, close);
    import("./growth240.js").then(m=>m.log("prompt")).catch(()=>{});
    shown = true;
    try { sessionStorage.setItem(key, "1"); } catch {}
    try { localStorage.setItem(key, "1"); } catch {}
  };
})();
