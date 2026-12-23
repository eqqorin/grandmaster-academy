// Browser-only friend game and puzzle challenge regression; loopback assets only.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium,webkit}=require('playwright');
const base=path.resolve(__dirname,'..');
const mime={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',wasm:'application/wasm',woff2:'font/woff2',svg:'image/svg+xml',png:'image/png',webp:'image/webp',json:'application/json'};
const server=http.createServer((req,res)=>{
  let file=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(file.endsWith('/'))file+='index.html';
  const full=path.resolve(base,'.'+file);
  if(!full.startsWith(base+path.sep)||req.method!=='GET'){res.writeHead(403).end();return}
  fs.readFile(full,(err,body)=>{if(err){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':mime[path.extname(full).slice(1)]||'application/octet-stream','Cache-Control':'no-store'});res.end(body)});
});
(async()=>{
  const safari=process.env.ENGINE==='webkit';
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/';
  const browser=safari?await webkit.launch():await chromium.launch({headless:true,channel:'chrome'});
  try{
    await require('./custom119.cjs')(browser,url,safari?390:1365);
    await require('./race99.cjs')(browser,url,safari?390:1365);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
