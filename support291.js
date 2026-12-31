import {project,publishable} from './config.js?v=warm1';

// One navigation tree, including the same links on narrow screens.
const menu=document.querySelector('.navToggle291');
if(menu){
  const nav=document.getElementById('nav'), more=nav.querySelector('.more');
  const small=matchMedia('(max-width:1050px)');
  const narrow=matchMedia('(max-width:650px)');
  const join=menu.parentElement.querySelector('.join');
  // Keep account creation accessible on phones without duplicating the link.
  function placeJoin(){
    if(!join)return;
    if(narrow.matches)nav.append(join);
    else menu.before(join);
  }
  placeJoin();
  narrow.addEventListener('change',placeJoin);
  function toggle(open){
    menu.setAttribute('aria-expanded',String(open));
    nav.classList.toggle('open291',open);
    more.open=open;
  }
  menu.onclick=()=>{
    const open=!nav.classList.contains('open291');
    toggle(open);
    if(open)nav.querySelector('a').focus({preventScroll:true});
  };
  small.addEventListener('change',()=>toggle(false));
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && (more.open||nav.classList.contains('open291'))){
      toggle(false);
      (small.matches?menu:more.querySelector('summary')).focus();
    }
  });
  for(const type of ['click','focusin'])document.addEventListener(type,e=>{
    if(!menu.contains(e.target)&&(!nav.contains(e.target)||(type==='click'&&e.target.closest('a'))))toggle(false);
  });
}

// Static pages share the existing session without mounting the member shell.
// Never silently submit as a different user if a permanent session expires.
async function sender(){
  const active=await window.supportSession291?.();
  if(active)return active;
  const session=storedSession291();
  if(!session?.access_token)return null;
  if(session.expires_at && session.expires_at<Date.now()/1000+5){
    if(session.user?.is_anonymous)return null;
    throw Error('session');
  }
  return {id:session.user.id,token:session.access_token};
}

function openSupport(topic='General Feedback',initial=''){
  if(document.getElementById('support291'))return;
  const dialog=document.createElement('dialog');
  dialog.id='support291';
  dialog.setAttribute('aria-labelledby','supportTitle291');
  dialog.innerHTML=`
    <div class="supportHead"><h2 id="supportTitle291">GM Academy support</h2>
    <button type="button" aria-label="Close" class="close291">×</button></div>
    <form>
      <label>Topic<select name="category" required autofocus>
        <option>Bug Report</option><option>Crownforge / Board Issue</option>
        <option>Account Help</option><option>General Feedback</option>
      </select></label>
      <label>Message<textarea name="message" required rows="5" maxlength="4000"
        aria-describedby="supportSafety291" placeholder="What happened, and what did you expect?"></textarea></label>
      <p id="supportSafety291">Leave out passwords, codes, private game links and ID documents.</p>
      <label>Reply Email (optional)<input name="reply_email" type="email" autocomplete="email"
        maxlength="254" pattern=".+@.+[.].+" placeholder="you@example.com"></label>
      <p>Only Academy admins can read this ticket. Include an email if you’d like a reply.</p>
      <button type="submit">Send message</button>
    </form>
    <p id="supportStatus291" role="status" tabindex="-1"></p>`;
  const form=dialog.querySelector('form'),status=dialog.querySelector('[role=status]');
  const submit=form.querySelector('[type=submit]'), msg=form.elements.message;
  form.elements.category.value=topic;
  msg.value=initial;
  if(window.academyLocalProfile && window.academyLocalProfile!=='guest' && typeof window.page==='function'){
    const historyButton=document.createElement('button');
    historyButton.type='button';
    historyButton.textContent='Earlier requests and player quotes';
    historyButton.onclick=()=>{dialog.close();window.page('support')};
    form.append(historyButton);
  }
  msg.oninput=()=>msg.setCustomValidity('');
  dialog.querySelector('.close291').onclick=()=>dialog.close();
  const close=()=>dialog.close();
  window.addEventListener('identityChanged',close);
  dialog.onclose=()=>{
    window.removeEventListener('identityChanged',close);
    dialog.remove();
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    if(submit.disabled)return;
    if(!msg.value.trim()){
      msg.setCustomValidity('Enter a message.');
      msg.reportValidity();
      return;
    }
    const category=form.elements.category.value,message=msg.value.trim();
    const reply_email=form.elements.reply_email.value.trim()||null;
    const path=location.pathname.replace(/index\.html$/,'').replace(/\/?$/,'/');
    const page_url='https://gmacademy.app'+(/^\/(?:[\w-]+\/)*$/.test(path)?path:'/');
    submit.disabled=true;
    for(const field of form.querySelectorAll("select,textarea,input"))field.disabled=true;
    status.textContent='Sending…';
    try{
      const user=await sender();
      if(!dialog.open)return;
      const response=await fetch(project+'/rest/v1/support_tickets',{
        method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
        signal:AbortSignal.timeout(12000),referrerPolicy:'no-referrer',
        headers:{apikey:publishable,'Content-Type':'application/json',Prefer:'return=minimal',
          ...(user?{Authorization:'Bearer '+user.token}:{})},
        body:JSON.stringify({category,message,reply_email,page_url,user_id:user?.id||null})
      });
      if(!response.ok)throw Error(response.status===401?'session':'request');
      // Finish the empty PostgREST response before allowing navigation.
      await response.text().catch(()=>{});
      form.reset();
      form.hidden=true;
      status.textContent='Message sent. Thank you for helping improve GM Academy.';
      status.focus();
    }catch(error){
      status.textContent=error.message==='session'?'Your session expired. Sign in again before sending.'
        :'Delivery could not be confirmed. Check your connection and try again.';
      submit.disabled=false;
      for(const field of form.querySelectorAll("select,textarea,input"))field.disabled=false;
    }
  };
  document.body.append(dialog);
  dialog.showModal();
  if(initial)msg.focus();
}
window.openSupport291=openSupport;
document.addEventListener('click',event=>{
  const link=event.target.closest('a[href="/contact/"],a[href="/contact/#feedback"],a[href="/?go=support"],[data-support],[data-page="support"],[data-jump202="support"]');
  if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button>0)return;
  event.preventDefault();
  event.stopPropagation();
  link.closest('details.more')?.removeAttribute('open');
  for(const button of document.querySelectorAll('#gm-menu[aria-expanded=true],.navToggle291[aria-expanded=true]'))button.click();
  openSupport(link.dataset.support||undefined);
},true);
if(location.pathname.replace(/\/$/,'')==='/contact' && location.hash==='#feedback')openSupport();

function storedSession291(){
  const read=(store,key)=>JSON.parse(store.getItem(key)||'null');
  const tab=read(sessionStorage,'gm-auth-tab-v1'),device=read(localStorage,'gm-device-session108');
  const marker=sessionStorage.getItem('gm-device-id108');
  if(marker&&marker!==device?.id)throw Error('session');
  return (marker?device:tab||device)||read(sessionStorage,'gm-first-mate-auth291');
}

// Presentation only. The destination checks membership independently.
if (document.body.classList.contains('gm-public') && !document.body.classList.contains('reader134')) {
  const links = Array.from(document.querySelectorAll('a[href^="/?account="],a[href^="/?join="]'),
    link => ({link, href:link.getAttribute('href'), text:link.textContent}));
  // Reuse the original links and disclosures. Keep the directory available without JS.
  const directory=document.querySelector('header .headerrow #nav');
  const more=directory?.querySelector('.more');
  const group=more?.querySelector('div');
  const destinations=[];
  const first=document.createElement("a");
  first.className="learnFirst349";
  let recorded=false;
  if(group){
    const old=Array.from(directory.querySelectorAll(':scope > a'));
    group.prepend(first,...old);
    for(const link of group.querySelectorAll("a[href]")){
      if(link.pathname===location.pathname)link.setAttribute("aria-current","page");
    }
    more.querySelector('summary').textContent='Learn';
    for(const name of ['Play','Puzzles','Game Review']){
      const a=document.createElement('a');
      a.textContent=name;
      directory.insertBefore(a,more);
      destinations.push(a);
    }
  }
  function refreshNavigation() {
    let member = false, reader = 'guest';
    try {
      const session = storedSession291();
      member = Boolean(session?.user?.id && !session.user.is_anonymous && session.access_token &&
        session.refresh_token && (!session.expires_at || session.expires_at > Date.now()/1000));
      if(member)reader=session.user.id;
    } catch { /* Storage unavailable. Leave public links usable. */ }
    if(group){
      const key='gm-last-reading349:'+reader;
      const lesson=/^\/(lessons|study-room)\/[a-z0-9-]+\/$/;
      const here=location.pathname.replace(/index\.html$/,'');
      let recent='';
      try{
        if(!recorded&&lesson.test(here))sessionStorage.setItem(key,here);
        recent=sessionStorage.getItem(key)||'';
      }catch{ /* Reading does not require storage. */ }
      recorded=true;
      const reopen=lesson.test(recent)&&recent!==here;
      first.href=reopen?recent:member?'/?go=coach':'/beginner-chess-lessons/';
      first.textContent=reopen?'Reopen last lesson':member?'My Coach':'New to chess? Start here';
      first.hidden=first.pathname===here&&!first.search;
    }
    for (const {link, href, text} of links) {
      const review = href.includes('next=gameReview');
      const account = href.startsWith('/?account=');
      link.setAttribute('href', !member ? href : review ? '/?go=gameReview' : account ? '/' : '/?go=online');
      link.textContent = !member ? (link.classList.contains('join')?'Join free':text) : review ? 'Open Game Review' : account ? 'Dashboard' : 'Play online';
    }
    const routes=member ? ['/?go=online','/?go=lab','/?go=gameReview'] : ['/#play','/#puzzle','/?quick=review'];
    destinations.forEach((a,i)=>a.setAttribute('href',routes[i]));
    document.body.dataset.viewer = member ? 'member' : 'guest';
  }
  refreshNavigation();
  window.addEventListener('pageshow',refreshNavigation);
  window.addEventListener('storage',e=>{
    if (!e.key || e.key==='gm-device-session108') refreshNavigation();
  });
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) refreshNavigation(); });
}

// Reuse refresh handling in the signed-in shell and the session-only reader
// on public pages. Guest puzzle sessions never qualify as a coach account.
export async function coachSession() {
  if (window.supportSession291) return window.supportSession291();
  const session = storedSession291();
  return session?.user?.is_anonymous ? null : sender();
}
