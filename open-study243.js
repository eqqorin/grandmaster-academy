document.addEventListener('toggle',async e=>{
  const panel=e.target;
  if(panel.id!=='plan243'||!panel.open||window.inMatch)return;
  const body=panel.querySelector('#myStudy243');
  try{
    const {coach}=await import('./practice243.js');
    if(panel.isConnected&&panel.open&&!window.inMatch)coach(body);
  }catch{body.textContent='Could not open practice. Close and reopen to try again.'}
},true);
