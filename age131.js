// Age in whole years is used locally, never submitted with an auth request.
export function ageScreen(el) {
  const gate=el("ageGate131"), years=el("years131"), note=el("ageNote131");
  const credentials=el("credentials"), key="gm-access-restricted131";
  let approved=false, restricted=false, next="";
  try { restricted=sessionStorage.getItem(key)==="1"; } catch {}

  function display(on) {
    gate.hidden=!on;
    credentials.classList.toggle("ageOnly131",on);
    if(on||!approved) credentials.classList.remove("betaNoticeAllowed131");
    if(on && restricted){
      years.disabled=true;
      gate.querySelector("button").hidden=true;
      note.textContent="Account access is unavailable. You can still explore the public games.";
      el("publicGames131").hidden=false;
    }
  }
  gate.onsubmit=event=>{
    event.preventDefault();
    if(restricted || gate.hidden || !gate.reportValidity())return;
    const answer=years.value.trim();
    years.value="";
    if(!/^[0-9]{1,3}$/.test(answer) || Number(answer)>125){
      note.textContent="Enter your age in whole years.";
      years.focus();
      return;
    }
    if(Number(answer)<13){
      restricted=true;
      try { sessionStorage.setItem(key,"1"); } catch {}
      display(true);
      note.tabIndex=-1;
      note.focus();
      return;
    }
    approved=true;
    // Only controls the optional paid testing notice on this form.
    // Neither voice nor a badge accepts a self-declared age.
    credentials.classList.toggle("betaNoticeAllowed131",Number(answer)>=18);
    display(false);
    if(next) el(next).click();
    else el("email").focus();
    next="";
  };
  display(restricted);
  return {
    reset(){ approved=false; next=""; years.value=""; display(restricted); },
    show(joining){ display(restricted || (joining && !approved)); },
    permit(provider=""){
      if(approved && !restricted)return true;
      next=provider;
      display(true);
      if(!restricted)years.focus();
      return false;
    }
  };
}
