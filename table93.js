// Academy replay. Piece origins follow the same projection as the 64 squares.
// The pieces use the transparent Blender renders from tools/sculpt93.py.
(() => {
  const tau = 2 * Math.PI;
  const gold = ['#854920','#ffe9a7','#b77d31','#ffe1a1','#d89649','#6f3f29'];
  const onyx = ['#171322','#564250','#382737','#241525','#4d3345','#120d18'];

  function project(width, height, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const elevation = .755, up = Math.sin(elevation), toward = Math.cos(elevation);
    function point(x, y, z=0) {
      const near = y*c+x*s;
      const k = 17/(17-near*toward-z*up);
      return [(x*c-y*s)*k, (near*up-z*toward)*k, k, near];
    }
    const corners = [-4.46,4.46].flatMap(x=>[-4.46,4.46].flatMap(y=>[point(x,y,-.445),point(x,y,1.08)]));
    const xs=corners.map(a=>a[0]), ys=corners.map(a=>a[1]);
    const l=Math.min(...xs), r=Math.max(...xs), t=Math.min(...ys), b=Math.max(...ys);
    const scale = Math.min(.969*width/(r-l),.967*height/(b-t));
    return (x,y,z) => {
      const [u,v,k,d]=point(x,y,z);
      return [width/2+(u-(l+r)/2)*scale,height/2+(v-(t+b)/2)*scale,k*scale,d];
    };
  }

  // Draw the moulding and playing surface once per position or viewpoint.
  function table(ctx, p, position) {
    const w=ctx.canvas.width, h=ctx.canvas.height;
    ctx.clearRect(0,0,w,h);
    const gradient=(colors,x1=0,y1=0,x2=w,y2=h*.25)=>{
      const ramp=ctx.createLinearGradient(x1,y1,x2,y2);
      colors.forEach((v,i)=>ramp.addColorStop(i/(colors.length-1),v));
      return ramp;
    };
    const metal=gradient(gold), ebony=gradient(onyx);
    function polygon(points, fill, edge, thickness=1) {
      ctx.beginPath();
      points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
      ctx.closePath();
      if(fill){ctx.fillStyle=fill;ctx.fill();}
      if(edge){ctx.lineWidth=thickness;ctx.strokeStyle=edge;ctx.stroke();}
    }
    function rect(r,z){
      return [p(-r,-r,z),p(r,-r,z),p(r,r,z),p(-r,r,z)];
    }
    const rim=[[4.28,-.445,'#0d0812'],[4.32,-.407,metal],[4.35,-.365,ebony],
      [4.35,-.29,'#170f1c'],[4.31,-.25,metal],[4.31,-.218,ebony],
      [4.31,-.078,'#110d19'],[4.36,-.045,metal],[4.36,-.012,ebony],[4.34,.013,metal]];
    for(let i=1;i<rim.length;i++){
      const [ra,za,side]=rim[i-1], [rb,zb]=rim[i];
      const a=rect(ra,za), b=rect(rb,zb);
      for(let j=0;j<4;j++){
        const k=(j+1)%4;
        if((a[k][0]-a[j][0])*(b[j][1]-a[j][1])-(a[k][1]-a[j][1])*(b[j][0]-a[j][0])<=0)continue;
        polygon([a[j],a[k],b[k],b[j]],side,side,.85);
      }
    }
    polygon(rect(4.34,.013),ebony,metal,w*.0017);
    for(const radius of [4.28,4.065,4.025])polygon(rect(radius,.013),null,metal,w*(radius===4.065 ? .0023 : .0011));
    for(const a of [-1,1])for(const b of [-1,1]){
      const x=a*4.17,y=b*4.17;
      polygon([p(x-.078,y),p(x,y-.092),p(x+.078,y),p(x,y+.092)],metal);
    }
    // Draw letters on the angled rail, clear of moving pieces.
    ctx.fillStyle='#ffe2a5';
    ctx.font='600 16px system-ui';
    ctx.textAlign='center';ctx.textBaseline='middle';
    function mark(x,y,label){
      const [u,v,k]=p(x,y), [u2,v2]=p(x+.1,y);
      ctx.save();ctx.translate(u,v);ctx.rotate(Math.atan2(v2-v,u2-u));
      ctx.scale(k*.0115,k*.0107);
      ctx.fillText(label,0,0);ctx.restore();
    }
    for(let i=0;i<8;i++){
      mark(i-3.5,4.178,'abcdefgh'[i]);
      mark(-4.175,i-3.5,String(8-i));
    }
    for(const {x,y,fill} of position){
      polygon([p(x-.5,y-.5),p(x+.5,y-.5),p(x+.5,y+.5),p(x-.5,y+.5)],fill,fill,1);
    }
    polygon(rect(4,0),gradient(['#fff1cb3b','#f4e8b208','#36183a14','#fff3c621'],0,h,w,0),'#291d28b0',1.2);
  }

  function paint(ctx, plate, atlas, p, position, travel) {
    const width=plate.width, height=plate.height;
    ctx.clearRect(0,0,width,height);ctx.drawImage(plate,0,0);
    const figures=[];
    for(const tile of position){
      if(tile.id===undefined)continue;
      let {x,y,id}=tile, z=0;
      if(travel && tile.at===travel.to){
        x+=(travel.x-x)*(1-travel.t);
        y+=(travel.y-y)*(1-travel.t);
        z=(id%6===4 ? .94 : .55)*Math.sin(Math.PI*travel.t);
      }
      const [u,v,k,d]=p(x,y,z);
      const [a,b,r]=p(x,y);
      figures.push({u,v,k,d,id});
      const size=id%6===5 ? .81 : 1;
      // A compact contact shadow and a softer directional one below each piece.
      ctx.save();
      ctx.translate(a,b);ctx.scale(size*r,size*r);
      for(const [dx,dy,sx,sy,alpha] of [[.12,.054,.64,.388,.45],[0,0,.448,.292,.86]]){
        ctx.save();
        ctx.translate(dx*(1+z),dy*(1+z));ctx.rotate(.21);
        ctx.scale(sx+z*.15,sy+z*.15);
        const shade=ctx.createRadialGradient(0,0,0,0,0,1);
        shade.addColorStop(0,'#150916');shade.addColorStop(.61,'#140914bd');shade.addColorStop(1,'#120a1500');
        ctx.globalAlpha=alpha/(1+z*5);ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);
        ctx.restore();
      }
      ctx.restore();
    }
    figures.sort((a,b)=>a.d-b.d);
    for(const {u,v,k,id} of figures){
      const w=1.38*k, h=1.84*k;
      ctx.drawImage(atlas,id%6*192,id<6?0:256,192,256,u-w/2,v-h*.75,w,h);
    }
  }

  window.academyReplayTable=(film,button,reduced)=>{
    const stage=film.parentElement, screen=stage.querySelector('canvas');
    const ctx=screen.getContext('2d'), plate=document.createElement('canvas'), base=plate.getContext('2d');
    if(!ctx||!base||!window.ResizeObserver)return;
    const atlas=new Image(), key='gm-replay-view';
    let loaded=false, enabled=true, frame=0, path, drag, projection, position;
    let yaw=-.295, target=yaw;
    try {
      const choice=localStorage.getItem(key);
      enabled=choice?choice==='3D':!navigator.connection?.saveData &&
        localStorage.getItem('gm84:guest:eco')!=='true';
    }catch{}
    function render(time){
      frame=0;
      if(!enabled||!loaded||!screen.width||!screen.isConnected||document.hidden)return;
      if(target!==yaw){
        yaw+=(target-yaw)*.22;
        if(Math.abs(target-yaw)<.001 || reduced.matches)yaw=target;
        projection=null;
      }
      if(!projection){
        projection=project(screen.width,screen.height,yaw);
        table(base,projection,position);
      }
      if(path){
        const t=Math.max(0,(time-path.start)/530);
        if(t>=1||reduced.matches)path=null;
        else path.t=t*t*(3-2*t);
      }
      paint(ctx,plate,atlas,projection,position,path);
      if(path||yaw!==target)request();
    }
    function request(){
      if(!frame)frame=requestAnimationFrame(render);
    }
    function resize(){
      if(!enabled||!loaded)return;
      const w=Math.min(1560,Math.round(screen.clientWidth*Math.min(3,devicePixelRatio||1)));
      if(!w)return;
      const h=Math.round(w*screen.clientHeight/screen.clientWidth);
      if(screen.width!==w||screen.height!==h){
        screen.width=plate.width=w;screen.height=plate.height=h;
        projection=null;
      }
      request();
    }
    function update(move){
      if(!loaded||!enabled)return;
      position=Array.from(film.children,(tile,i)=>{
        const svg=tile.querySelector('svg');
        return {x:i%8-3.5,y:(i>>3)-3.5,at:tile.dataset.at,
          fill:getComputedStyle(tile).backgroundColor,id:svg?Number(svg.dataset.sculpt):undefined};
      });
      projection=null;path=null;
      if(move&&!reduced.matches){
        const from=position.find(t=>t.at===move.slice(0,2));
        path={start:performance.now(),to:move.slice(2),x:from.x,y:from.y,t:0};
      }
      request();
    }
    function display(){
      stage.classList.toggle('depth93',enabled&&loaded);
      button.textContent=enabled?'2D':'3D';
      button.setAttribute('aria-label',enabled?'Switch replay to 2D':'Switch replay to 3D');
      button.hidden=false;
      if(enabled&&loaded){update();resize();}
    }
    atlas.onload=()=>{loaded=true;display();};
    atlas.onerror=()=>{enabled=false;display();button.hidden=true;};
    const load=()=>{if(!atlas.src)atlas.src='assets/sculpt93.webp';};
    button.onclick=()=>{
      enabled=!enabled;
      if(enabled)load();
      display();
      try{localStorage.setItem(key,enabled?'3D':'2D');}catch{}
    };
    const camera=value=>{target=Math.min(.56,Math.max(-.56,value));request();};
    screen.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      screen.setPointerCapture(e.pointerId);
      drag={x:e.clientX,yaw,id:e.pointerId};
    };
    screen.onpointermove=e=>{
      if(drag&&drag.id===e.pointerId)camera(drag.yaw+(drag.x-e.clientX)*1.7/screen.clientWidth);
    };
    screen.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null;};
    screen.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;
      e.preventDefault();camera(e.key==='Home'?-.295:target+(e.key==='ArrowLeft' ? .1 : -.1));
    };
    new ResizeObserver(resize).observe(screen);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)resize();});
    // Keep the original 2D replay until the 3D artwork is ready.
    // An explicit 3D request above still starts loading immediately.
    if(enabled && window.IntersectionObserver){
      const nearby=new IntersectionObserver(entries=>{
        if(!entries.some(entry=>entry.isIntersecting))return;
        nearby.disconnect();
        if(enabled)load();
      },{rootMargin:'320px 0px'});
      nearby.observe(stage);
    }else if(enabled)load();
    else display();
    return update;
  };
})();
