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
