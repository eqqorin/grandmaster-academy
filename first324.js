// Keep secondary styles in their original cascade positions. Activate the
// group in one pass, including when a single request fails.
const sheets324=[];
const cascade324=Promise.all(Array.from(document.querySelectorAll('template[data-secondary324]'),slot=>
  new Promise(resolve=>{
    const sheet=slot.content.firstElementChild;
    sheets324.push(sheet);
    sheet.media='print';
    sheet.onload=sheet.onerror=resolve;
    slot.replaceWith(sheet);
  })
)).then(()=>{for(const sheet of sheets324)sheet.media='all'});
const curriculum324=document.getElementById('gm-curriculum');
if(curriculum324 && window.IntersectionObserver){
  const near=new IntersectionObserver(entries=>{
    if(!entries.some(entry=>entry.isIntersecting))return;
    curriculum324.removeAttribute('data-art-pending');
    near.disconnect();
  },{rootMargin:'240px'});
  near.observe(curriculum324);
}else curriculum324?.removeAttribute('data-art-pending');

// Start the ordered player scripts once the static page can render.
// Native ordered loading keeps the piece renderer ahead of both boards.
for(const source of document.getElementById('player324').content.querySelectorAll('script')){
  const script=document.createElement('script');
  script.async=false;
  // Cloning just src used to discard the priority hint from the template.
  // Leave bandwidth for the fonts and CSS that determine first paint.
  if(source.hasAttribute("fetchpriority"))script.setAttribute("fetchpriority",source.getAttribute("fetchpriority"));
  if(source.type)script.type=source.type;
  script.src=source.src;
  document.head.append(script);
}
