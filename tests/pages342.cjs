const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {chromium,webkit}=require('playwright')
const pages=Array.from(fs.readFileSync('sitemap.xml','utf8').matchAll(/<loc>([^<]+)<\/loc>/g),m=>new URL(m[1]).pathname)
const errors=[]
const check=require('./workspace140.cjs')
async function run(){
 const browser=await (process.env.ENGINE==='webkit'?webkit:chromium).launch()
 try{
 for(const width of [390,1366]){
   const {page,context,errors:issues}=await check(browser,width,false,{live:true})
   try{
     for(const name of ['home','online','watch','players','library','train','review','arena','double97','creator','journal84','settings','coach','gameReview','paths','lab','progress','account','dailyThree','guessElo','importGame','analysisBoard','editor','scanner','chessClock','endings','circle','activity66','study']){
       try{
         await page.evaluate(n=>window.page(n),name)
         await page.locator('main > section:not(.hidden):not([hidden])').first().waitFor({state:'attached',timeout:3000})
         const r=await page.evaluate(async()=>{
           await document.fonts.ready
           await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
           const active=document.querySelector('main > section:not(.hidden):not([hidden])')
           const visible=active&&[active,...active.children,...active.querySelectorAll('button,h1,h2')].some(el=>el.offsetHeight>0 && el.offsetWidth>0)
           return [active?.id,document.documentElement.scrollWidth,getComputedStyle(document.body).backgroundColor,visible]
         })
         console.log('workspace',width,name,...r)
         if(r[0]!==name||r[1]>width+2||!r[3]||r[2]!=="rgb(13, 13, 12)") errors.push([width,name,...r])
       }catch(e){errors.push([width,name,e.message.slice(0,120)])}
     }
     await page.evaluate(()=>window.openSupport291())
     await page.locator('#support291[open]').waitFor()
     const dialog=await page.locator('#support291').boundingBox()
     if(!dialog||dialog.x<0||dialog.x+dialog.width>width+1)errors.push(['support',width])
     await page.locator('#support291 .close291').click()
     errors.push(...issues)
   }finally{await context.close()}
 }
 assert.ok(pages.length>=59)
 for(const state of ['guest','member']){
   const ctx=await browser.newContext({serviceWorkers:'block',hasTouch:true})
   await ctx.routeWebSocket(/.*/,ws=>ws.close())
   await ctx.route('**/*',route=>{
     const url=new URL(route.request().url())
     const file=path.resolve('.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''))
     if(url.pathname==='/rest/v1/rpc/academy_membership'&&state==='member')return route.fulfill({json:{verified:true,handle:'Fixture'}})
     if(url.origin!=='https://academy.test'||!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort()
     return route.fulfill({path:file})
   })
   if(state==='member')await ctx.addInitScript(()=>sessionStorage.setItem('gm-auth-tab-v1',JSON.stringify({user:{id:'00000000-0000-4100-8100-000000000140'},access_token:'fixture',refresh_token:'fixture',expires_at:Date.now()/1000+3600})))
   const p=await ctx.newPage()
   p.setDefaultTimeout(6000)
   p.on('pageerror',e=>errors.push([p.url(),e.message]))
   for(const route of [...pages,'/email-preferences/']){
     if(route==='/'&&state==='member')continue // real shell covered by check() above
     try{
       await p.goto('https://academy.test'+route)
       await p.evaluate(()=>document.fonts.ready)
       for(const width of [320,390,1366]){
         await p.setViewportSize({width,height:width===320?568:844})
         const info=await p.evaluate(async state=>{
           await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
           const d=document.documentElement, problems=[]
           if(d.scrollWidth>innerWidth+2)problems.push('overflow '+d.scrollWidth+' '+[...document.querySelectorAll('body *')].filter(el=>el.getBoundingClientRect().right>innerWidth+2&&el.offsetWidth).slice(0,4).map(el=>el.id||el.className||el.tagName).join(','))
           const bg=getComputedStyle(document.body).backgroundColor
           if(!/^rgb\((?:[0-3]?\d),/.test(bg))problems.push(bg)
           const nav=document.querySelector('.headerrow')
           if(nav){
             if(document.body.dataset.viewer!==state)problems.push('state')
             const link=nav.querySelector('.sign')
             if(link?.getAttribute('href')!==(state==='member'?'/':'/?account=1'))problems.push('link')
             const b=nav.querySelector('.navToggle291')
             if(innerWidth<600 && b){
               b.click()
               if(!nav.querySelector('#nav')?.offsetWidth)problems.push('menu')
               b.click()
             }
           }
           if(nav){
             const actual=Array.from(nav.querySelectorAll('#nav > a:not(.join)'),a=>a.getAttribute('href'))
             const expected=state==='member'?['/?go=online','/?go=lab','/?go=gameReview']:['/#play','/#puzzle','/?quick=review']
             if(actual.join()!==expected.join())problems.push('destinations '+actual.join())
             if(nav.querySelector('.join')?.getAttribute('href')!==(state==='member'?'/?go=online':'/?join=1'))problems.push('action')
             if(nav.querySelectorAll('details.more a').length<6)problems.push('directory')
           }
           if(!document.querySelector('main')||!document.body.innerText.trim())problems.push('blank')
           return problems
         },state)
         if(info.length)errors.push([route,state,width,...info])
       }
     }catch(e){errors.push([route,state,e.message.slice(0,100)])}
   }
   console.log(state,'sitemap and email preferences checked, including workspace home',pages.length)
   await ctx.close()
 }
 }finally{await browser.close()}
 console.log('Failures',JSON.stringify(errors))
 assert.equal(errors.length,0)
}
run().catch(e=>{console.error(e);process.exitCode=1})
