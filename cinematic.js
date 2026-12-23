(() => {
const canvas=(globalThis.academyViews ?? document).getElementById("cinematicScene");
if(!canvas)return;
try {
const gl=canvas.getContext("webgl",{alpha:true,antialias:true});
if(!gl)return;
const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
const p=gl.createProgram();
gl.attachShader(p,shader(gl.VERTEX_SHADER,`attribute vec3 pos;attribute vec3 normal;uniform float angle;varying vec3 n;varying vec3 v;void main(){float c=cos(angle),s=sin(angle);mat3 r=mat3(c,0.,-s,0.,1.,0.,s,0.,c);v=r*pos;n=r*normal;float y=v.y*.96-v.z*.28;float z=v.y*.28+v.z*.96;gl_Position=vec4(v.x*.76,y*.76,z*.15,1.);}`));
gl.attachShader(p,shader(gl.FRAGMENT_SHADER,`precision mediump float;varying vec3 n;varying vec3 v;void main(){vec3 N=normalize(n);vec3 L=normalize(vec3(-.6,.9,1.));float d=max(dot(N,L),0.);float spec=pow(max(dot(N,normalize(L+vec3(0.,0.,1.))),0.),32.);float rim=pow(1.-abs(N.z),3.);vec3 gold=vec3(.72,.43,.12);gl_FragColor=vec4(gold*(.25+d*.95)+vec3(1.,.86,.5)*spec+vec3(.15,.37,.25)*rim,1.);}`));
gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error("link");gl.useProgram(p);
const profile=[[-1,.58],[-.94,.64],[-.85,.64],[-.8,.49],[-.72,.48],[-.65,.35],[-.45,.26],[-.15,.19],[.15,.22],[.28,.36],[.36,.38],[.42,.27],[.55,.33],[.65,.44],[.73,.39],[.78,.23],[.88,.16],[.94,.17],[.96,0]];
const vertices=[];const push=(j,i)=>{const [y,r]=profile[j],a=i*Math.PI*2/64;const prev=profile[Math.max(0,j-1)],next=profile[Math.min(profile.length-1,j+1)];const dy=next[0]-prev[0],dr=next[1]-prev[1],l=Math.hypot(dy,dr)||1;vertices.push(r*Math.cos(a),y,r*Math.sin(a),dy/l*Math.cos(a),-dr/l,dy/l*Math.sin(a));};
for(let j=0;j<profile.length-1;j++)for(let i=0;i<64;i++){push(j,i);push(j+1,i);push(j,i+1);push(j,i+1);push(j+1,i);push(j+1,i+1);}
const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
for(const [name,offset] of [["pos",0],["normal",12]]){const a=gl.getAttribLocation(p,name);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,24,offset);}
gl.enable(gl.DEPTH_TEST);const angle=gl.getUniformLocation(p,"angle");
const draw=()=>{gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniform1f(angle,.4);gl.drawArrays(gl.TRIANGLES,0,vertices.length/6);};
draw();canvas.parentElement.classList.add("rendered");
canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();canvas.parentElement.classList.remove("rendered");});
}catch(e){console.warn("Cinematic fallback",e);}
})();