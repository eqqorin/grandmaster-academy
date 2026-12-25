(() => {
'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
function filter(num){
 $$('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===num)))
 $$('[data-post]').forEach(a=>{a.hidden=!(num==='0'||num===a.dataset.post);a.querySelector('details').open=num==='0'?a.dataset.post==='1':true})
}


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
