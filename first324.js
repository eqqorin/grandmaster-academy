// Non-critical CSS is discovered with the document and stays in cascade
// order. Activate before deferred controllers run, including direct member links.
for(const link of document.querySelectorAll('link[data-enhancement324]'))link.media='all';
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
