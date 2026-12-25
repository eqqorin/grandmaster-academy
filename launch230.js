// One invitation across public routes. Practice scores stay separate from the two introductory puzzles.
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
    link.textContent = "Create Free Account";
    const close = document.createElement("button");
    close.type = "button";
    close.setAttribute("aria-label", "Dismiss account invitation");
    close.textContent = "×";
    close.onclick = () => card.remove();
    const copy = document.createElement("span");
    copy.append(link, " for personalized training and Academy Honors.");
    card.append(copy, close);
    import("./growth240.js").then(m=>m.log("prompt")).catch(()=>{});
    shown = true;
    try { sessionStorage.setItem(key, "1"); } catch {}
    try { localStorage.setItem(key, "1"); } catch {}
  };
})();

// Keep the next lesson usable even if Auth is offline or still starting.
window.firstMate291=(anchor,move)=>{
  if(window.academyLocalProfile!=='guest')return;
  const card=document.createElement('aside');
  card.className='mateInvite291';
  card.setAttribute('role','status');
  card.textContent='Nice find! Create a free account to save your streak and unlock your 30-day plan';
  const link=document.createElement('a');
  link.href='/?join=1';
  link.textContent='Create Free Account';
  link.onclick=event=>{
    event.preventDefault();
    anchor.closest('dialog')?.close();
    document.getElementById('join240').click();
  };
  const status=document.createElement('small');
  card.append(document.createElement('br'),link,status);
  anchor.after(card);
  import('./growth240.js').then(m=>m.log('prompt')).catch(()=>{});
  import('./first-mate291.js').then(m=>m.recordMate(move)).catch(()=>false).then(saved=>{
    status.textContent=saved?'First checkmate medal earned.':'First checkmate medal earned. Sign in on this tab to sync.';
  });
};
