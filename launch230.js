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
  card.textContent='Nice find! Try another lesson or save your medal.';
  const link=document.createElement('a');
  link.href='/?join=1';
  link.textContent='Create Free Account';
  link.onclick=event=>{
    event.preventDefault();
    anchor.closest('dialog')?.close();
    document.getElementById('join240').click();
  };
  const status=document.createElement('small');
  const save=document.createElement('button');
  save.type='button';
  save.className='save323';
  save.textContent='Save medal · 13+';
  status.textContent='Save your move, medal and time under a temporary ID for 30 days. Sign in on this tab to link it.';
  const confirm=document.createElement('label');
  confirm.className='confirm323';
  const consent=document.createElement('input');
  consent.type='checkbox';
  confirm.append(consent,'I am 13 or older and want to save this result.');
  function restricted(){
    try{return sessionStorage.getItem('gm-access-restricted131')==='1'}catch{return true}
  }
  save.disabled=true;
  consent.onchange=()=>{
    save.disabled=!consent.checked||restricted();
    if(consent.checked&&save.disabled)status.textContent='Saving is unavailable in this tab. You can keep playing without saving.';
  };
  save.onclick=async()=>{
    if(!consent.checked||restricted())return;
    if(save.disabled||window.academyLocalProfile!=='guest')return;
    consent.disabled=save.disabled=true;
    status.textContent='Saving medal…';
    let saved=false;
    try{
      const medals=await import('./first-mate291.js');
      if(!card.isConnected||restricted()||window.academyLocalProfile!=='guest')return;
      saved=await medals.recordMate(move);
    }catch{}
    if(!card.isConnected)return;
    consent.disabled=save.disabled=!!saved;
    save.textContent=saved?'Medal saved':'Retry save · 13+';
    status.textContent=saved?'First checkmate medal earned.':'Save not confirmed. Stay on this tab and retry when connected.';
  };
  card.append(status,confirm,save,link);
  anchor.after(card);
  import('./growth240.js').then(m=>m.log('prompt')).catch(()=>{});
};
