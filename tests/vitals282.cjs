const assert=require('node:assert/strict');
const fs=require('node:fs');
module.exports=async function(browser){
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
 try{
  await page.route('**/*',route=>{
   const path=new URL(route.request().url()).pathname.slice(1);
   if(!path)return route.fulfill({contentType:'text/html',body:'<h1>Timing test</h1>'});
   if(!['vitals282.mjs','assets/web-vitals282.mjs'].includes(path))return route.abort();
   return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path)});
  });
  await page.goto('https://academy.test/');
  const batches=await page.evaluate(async()=>{
    const {captureVitals}=await import('/vitals282.mjs');
    const lib=await import('/assets/web-vitals282.mjs');
    const calls=[];
    const send=async(op,data)=>calls.push({op,data});
    const fake={};
    for(const name of ['LCP','CLS','INP','TTFB']){
      if(typeof lib['on'+name]!=='function')throw Error(name);
      fake['on'+name]=fn=>fn({name,value:name==='CLS'?.023:144,navigationURL:'never transmit',entries:['private']});
    }
    captureVitals(()=>false,send,fake);
    captureVitals(()=>true,send,fake);
    dispatchEvent(new Event('stopVitals282'));
    captureVitals(()=>true,send,fake);
    dispatchEvent(new Event('pagehide'));
    dispatchEvent(new Event('pagehide'));
    return calls;
  });
  assert.deepEqual(batches,[{op:'sample',data:{layout:'phone',build:Number(fs.readFileSync('member220.html','utf8').match(/Grandmaster Academy · v(\d+) /)[1]),values:{lcp:144,cls:23,inp:144,ttfb:144}}}]);
  console.log('PASS real-user metric field allowlist, opt-out and one submission per visit');
 }finally{await page.close()}
};
