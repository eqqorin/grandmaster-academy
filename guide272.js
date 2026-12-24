(() => {
'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
function draftEvents(){
 const form=$('#contact269')
 form.oninput=()=>{$('#draft').hidden=true;$('#contactStatus269').textContent='';$('#message').setCustomValidity('')}
 form.onsubmit=e=>{
  e.preventDefault()
  const topic=$('#topic').value,name=$('#yourName').value.trim(),msg=$('#message').value.trim()
  if(!msg){$('#message').setCustomValidity('Enter a message before previewing your email.');$('#message').reportValidity();return}
  const subject='GM Academy — '+topic
  const body=msg+(name?'\n\n'+name:'')
  $('#draftText').textContent='To: Eqqorin@gmail.com\nSubject: '+subject+'\n\n'+body
  $('#openMail').href='mailto:Eqqorin@gmail.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)
  $('#draft').hidden=false;$('#contactStatus269').textContent='Draft ready to review.'
  $('#openMail').focus({preventScroll:true});$('#draft').scrollIntoView({block:'nearest'})
 }
 $('#editMail').onclick=()=>{$('#draft').hidden=true;$('#contactStatus269').textContent='';$('#message').focus()}
}
function filter(num){
 $$('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===num)))
 $$('[data-post]').forEach(a=>{a.hidden=!(num==='0'||num===a.dataset.post);a.querySelector('details').open=num==='0'?a.dataset.post==='1':true})
}

if($('#contact269'))draftEvents();
if($('.journal')){
 const aliases={openings:'italian',tournaments:'clock',endgames:'promotion'};
 function openPost(){
   const slug=location.hash.slice(1);
   const target=document.getElementById(Object.hasOwn(aliases,slug)?aliases[slug]:slug);
   if(!target?.dataset.post)return;
   filter(target.dataset.post);
   target.scrollIntoView({block:'start'});
 }
 $$('[data-filter]').forEach(b=>b.onclick=()=>{
   filter(b.dataset.filter);
   if(location.hash)history.replaceState(history.state,'',location.pathname+location.search);
 });
 addEventListener('hashchange',openPost);
 openPost();
}
})();
