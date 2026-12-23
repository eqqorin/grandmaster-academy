// Shortcuts open the original controls. Account role checks stay with the server.
const el=id=>document.getElementById(id);
const panel=el('adminPanel');
const adminLink=document.querySelector('[data-jump202="adminPanel"]');
const member=()=>window.academyLocalProfile!=="guest"&&!!window.academyLocalProfile;
const visibility=()=>{
  adminLink.hidden=!member()||panel.hidden;
  for(const b of document.querySelectorAll('#settings [data-jump202]')){
    if(['alerts','push','privacy202'].includes(b.dataset.jump202))b.hidden=!member();
  }
};
new MutationObserver(visibility).observe(panel,{attributes:true,attributeFilter:['hidden']});
window.addEventListener('identityChanged',visibility);
visibility();

function reveal(details){
  if(!details||details.hidden)return;
  details.open=true;
  const title=details.querySelector('summary');
  title.focus({preventScroll:true});
  title.scrollIntoView({block:'start'});
}
for(const b of document.querySelectorAll('[data-jump202]')){
  b.addEventListener('click',()=>{
    if(window.inMatch||b.hidden)return;
    const id=b.dataset.jump202;
    if(id==='support'){
      window.page('support');
      el('feedbackType').focus();
      return;
    }
    if(id==='alerts'){
      el('activityBell').click();
      if(el('activityPanel').open)reveal(el('activityPrefs'));
      return;
    }
    if(id==='push'){
      el('pushAccount118').click();
      return;
    }
    if(id==='privacy202'&&el('account').classList.contains('hidden'))window.page('account');
    reveal(el(id));
  });
}
