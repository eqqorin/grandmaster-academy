// Apply footer, study and optional control styles as their downloads finish.
for(const sheet of document.querySelectorAll('link[data-secondary324]')){
  const enable=()=>{sheet.media='all'};
  if(sheet.sheet)enable();
  else sheet.addEventListener('load',enable,{once:true});
}
const curriculum324=document.getElementById('gm-curriculum');
if(curriculum324 && window.IntersectionObserver){
  curriculum324.setAttribute('data-art-pending','');
  const near=new IntersectionObserver(entries=>{
    if(!entries.some(entry=>entry.isIntersecting))return;
    curriculum324.removeAttribute('data-art-pending');
    near.disconnect();
  },{rootMargin:'240px'});
  near.observe(curriculum324);
}
