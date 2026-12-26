// Activate supplemental styles together to avoid repeated layouts during board setup.
const sheets324=[...document.querySelectorAll('link[data-secondary324]')];
const ready324=Promise.all(sheets324.map(link=>new Promise(done=>{
  if(link.sheet)return done();
  link.addEventListener('load',done,{once:true});
  link.addEventListener('error',done,{once:true});
})));
const cascade324=Promise.race([ready324,new Promise(resolve=>window.addEventListener("load",()=>resolve(),{once:true}))]).then(()=>{for(const link of sheets324)link.media='all'});
const curriculum324=document.getElementById('gm-curriculum');
if(curriculum324 && window.IntersectionObserver){
  const near=new IntersectionObserver(entries=>{
    if(!entries.some(entry=>entry.isIntersecting))return;
    curriculum324.removeAttribute('data-art-pending');
    near.disconnect();
  },{rootMargin:'240px'});
  near.observe(curriculum324);
}else curriculum324?.removeAttribute('data-art-pending');
