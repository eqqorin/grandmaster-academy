// Apply supporting styles together as soon as their downloads finish.
// Source order is unchanged. The visible hero has its styles in the HTML.
(()=>{
 const links=[...document.querySelectorAll('link[data-enhancement324]')];
 const settled=link=>new Promise(resolve=>{
   if(link.sheet)return resolve();
   link.addEventListener('load',resolve,{once:true});
   link.addEventListener('error',resolve,{once:true});
 });
 let done=false;
 function apply(){
   if(done)return;
   done=true;
   for(const link of links)link.media='all';
   if(links.every(link=>link.sheet)){
     document.getElementById('cover324')?.remove();
     document.getElementById('first324')?.remove();
   }
 }
 Promise.all(links.map(settled)).then(apply);
 window.addEventListener('load',apply,{once:true});
})();
const board324=document.getElementById('mateBoard');
if(board324){
  const ready=new MutationObserver(()=>{
    if(board324.querySelector('button')){
      board324.removeAttribute('aria-busy');
      ready.disconnect();
    }
  });
  ready.observe(board324,{childList:true});
}
