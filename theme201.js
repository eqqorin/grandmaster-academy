// The puzzle shell loads profile-storage first, just like the main app.
function applyTheme201(){
  let mode="light";
  try{mode=localStorage.getItem("gm-ui-mode")||"light"}catch{}
  document.documentElement.dataset.theme201=mode==="light"?"light":"dark";
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.content="#0d0d0c";
}
applyTheme201();
window.addEventListener("pageshow",applyTheme201);
