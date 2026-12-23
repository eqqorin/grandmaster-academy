// Render locally from public brand art and a short result. No move histories,
// account details or invitation tokens are included in the exported image.
function add(root,tag,name,text){
  const n=document.createElement(tag);
  if(text)n.textContent=text;
  if(name)n.id=name;
  if(tag==="button")n.type="button";
  root.append(n);
  return n;
}
async function draw(title,detail){
  const canvas=document.createElement("canvas");
  canvas.width=1080;
  canvas.height=1350;
  const ctx=canvas.getContext("2d");
  const art=new Image();
  art.src="assets/knight92.webp";
  await Promise.allSettled([art.decode(),document.fonts?.load('700 80px "Academy Display"'),document.fonts?.load("700 42px AcademySans")]);
  const gold="#ffda98";
  const shade=ctx.createLinearGradient(0,0,0,1350);
  shade.addColorStop(0,"#100c1a");shade.addColorStop(.5,"#35203c");shade.addColorStop(1,"#0e0916");
  ctx.fillStyle=shade;ctx.fillRect(0,0,1080,1350);
  if(art.naturalWidth)ctx.drawImage(art,-235,103,1280,853);
  else{
    ctx.font="normal 480px serif";ctx.fillStyle=gold;ctx.textAlign="center";ctx.fillText("♞",540,655);
  }
  const shadow=ctx.createLinearGradient(0,100,0,960);
  for(const [pos,col] of [[0,"#100c1a"],[.14,"#110a1800"],[.67,"#110a1800"],[1,"#110a18"]])shadow.addColorStop(pos,col);
  ctx.fillStyle=shadow;ctx.fillRect(0,100,1080,1250);
  ctx.strokeStyle="#e1b67599";ctx.lineWidth=2;ctx.strokeRect(34,34,1012,1282);
  function words(text,y,size,color,font="AcademySans, sans-serif",limit=906){
    ctx.fillStyle=color;ctx.textAlign="center";
    do{ctx.font="700 "+size--+"px "+font;}while(ctx.measureText(text).width>limit&&size>27);
    ctx.fillText(text,540,y,limit);
  }
  function jewel(y){
    ctx.fillStyle=gold;ctx.save();ctx.translate(540,y);ctx.rotate(Math.PI/4);ctx.fillRect(-9,-9,18,18);ctx.restore();
    ctx.fillStyle="#e2b77a88";ctx.fillRect(160,y-1,339,2);ctx.fillRect(581,y-1,339,2);
  }
  words("GRANDMASTER   ACADEMY",107,37,gold);
  words(title,963,123,"#fff9ec",'"Academy Display", Georgia, serif');
  words(detail,1046,44,"#f3d9ad");
  jewel(1126);
  words("gmacademy.app",1242,60,gold,'"Academy Display", Georgia, serif');
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("Image encoding failed")),"image/png"));
}
export async function showResult117(title,detail,url,render=draw){
  if((globalThis.academyViews ?? document).getElementById("art117"))return;
  const dlg=add(document.body,"dialog","art117");
  dlg.setAttribute("aria-labelledby","artTitle117");
  const head=add(dlg,"div");head.className="artHeader117";
  add(head,"strong","artTitle117","Share result");
  const close=add(head,"button","closeArt117","×");
  close.setAttribute("aria-label","Close image preview");
  const dismiss=()=>dlg.close();
  close.onclick=dismiss;
  const status=add(dlg,"p","","Creating your image…");
  status.setAttribute("role","status");
  let path;
  const exitEvents=["identityChanged","visit","liveStart","pagehide"];
  const release=()=>{
    if(path)setTimeout(()=>URL.revokeObjectURL(path),30000);
    for(const name of exitEvents)window.removeEventListener(name,dismiss);
    dlg.remove();
  };
  dlg.onclose=release;
  for(const name of exitEvents)window.addEventListener(name,dismiss);
  try{
    dlg.showModal();
    const blob=await render(title,detail);
    if(!dlg.open)return;
    status.textContent="";
    path=URL.createObjectURL(blob);
    const image=add(dlg,"img");
    image.alt=title+" · "+detail+" · Grandmaster Academy";
    // The Academy allows local data: images, while object URLs are reserved for downloads.
    image.src=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(blob);
    });
    await image.decode();
    if(!dlg.open)return;
    const bar=add(dlg,"div");bar.className="artOptions117";
    const save=add(bar,"a","saveArt117","Save PNG");
    save.href=path;save.download="Grandmaster-Academy.png";
    const file=new File([blob],save.download,{type:"image/png"});
    let canShare=false;
    try{canShare=navigator.share&&navigator.canShare?.({files:[file]});}catch{}
    if(canShare){
      add(bar,"button","","Share image").onclick=async()=>{
        try{await navigator.share({files:[file],title,text:title+" · "+detail+" · "+url});}
        catch(e){if(e.name!=="AbortError")status.textContent="Save the PNG to share it from your device.";}
      };
    }else{
      add(bar,"button","","Copy result").onclick=async()=>{
        try{await navigator.clipboard.writeText(title+" · "+detail+" · "+url);status.textContent="Result copied.";}
        catch{status.textContent="Save the PNG to share it from your device.";}
      };
    }
  }catch{
    if(!dlg.open)return release();
    status.textContent="Couldn’t create your image. Reopen this preview to try again.";
  }
}
