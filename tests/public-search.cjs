// Check what a reader or crawler receives before the interactive app starts.
module.exports=async function publicPages(browser){
 const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
 const pages=[...fs.readFileSync('sitemap.xml','utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
 assert.ok(pages.length>=59);assert.equal(new Set(pages).size,pages.length);
 const context=await browser.newContext({serviceWorkers:'block'});
 const origin='https://academy.test';
 const titles=new Set(),descriptions=new Set();
 try{
  await context.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   const file=path.resolve('.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));
   if(!file.startsWith(process.cwd()+path.sep))return route.abort();
   const type={'.html':'text/html','.css':'text/css','.woff2':'font/woff2'}[path.extname(file)];
   if(!type||!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file,contentType:type});
  });
  const tab=await context.newPage();
  for(const url of pages){
   const target=new URL(url);
   assert.equal(target.origin,'https://gmacademy.app');
   await tab.goto(origin+target.pathname,{waitUntil:'load'});
   const data=await tab.evaluate(()=>{
    const tag=q=>document.querySelector(q);
    const schema=JSON.parse(tag('script[type="application/ld+json"]').textContent);
    const page=schema['@graph']?.find(o=>o['@type']==='WebPage')||schema;
    return {title:document.title,desc:tag('meta[name=description]').content,
      canonical:tag('link[rel=canonical]').href,h1:document.querySelectorAll('h1').length,
      robot:tag('meta[name=robots]')?.content||'',page,
      social:[tag('meta[property="og:title"]').content,tag('meta[name="twitter:description"]').content],
      link:tag('.practice291 a')?.pathname};
   });
   assert.equal(data.canonical,url);assert.equal(data.h1,1,url);
   assert.ok(data.title&&data.desc&&!titles.has(data.title)&&!descriptions.has(data.desc),url);
   titles.add(data.title);descriptions.add(data.desc);
   assert.doesNotMatch(data.robot,/noindex/i);
   assert.deepEqual(data.social,[data.title,data.desc],url);
   assert.equal(data.page.description,data.desc,url);assert.equal(data.page.url,url);
   if(target.pathname!=='/')assert.equal(data.page.breadcrumb.itemListElement.at(-1).item,url);
   if(data.link)assert.ok(pages.includes(target.origin+data.link),url);
   for(const width of [360,1366]){
    await tab.setViewportSize({width,height:860});
    const report=await tab.evaluate(()=>{
     const block=document.querySelector('.practice291');
     if(!block||!block.getClientRects().length)return null;
     const link=block.querySelector('a').getBoundingClientRect(),r=block.getBoundingClientRect();
     return {left:r.left,right:r.right,overflow:block.scrollWidth-block.clientWidth,height:link.height};
    });
    if(report)assert.ok(report.left>=-1&&report.right<=width+1&&report.overflow<=1&&report.height>=44,url+' '+width+' '+JSON.stringify(report));
   }
  }
  console.log('PASS public SEO and responsive practice links',pages.length);
 }finally{await context.close()}
};
