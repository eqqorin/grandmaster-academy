const name='arena-shell-v1'
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(name)
 const html=await fetch('/',{cache:'reload'})
 if(!html.ok)throw Error('Shell unavailable')
 const paths=[... (await html.clone().text()).matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m=>m[1])
 await cache.addAll(paths)
 await cache.put('/',html)
})()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(u.origin!==location.origin||e.request.method!=='GET'||u.search)return
 if(u.pathname==='/'||u.pathname.startsWith('/assets/'))
   e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)))
})
