// Generate from canonical static pages. GitHub Pages serves these directories
// directly. Cloudflare Pages can also canonicalize slashless URLs before serving their own HTML.
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const origin='https://gmacademy.app',paths=[],titles=new Set(),descriptions=new Set();
const privateRoutes=new Set(['/beta/','/reviewer/','/email-preferences/','/comeback/',...Array.from({length:7},(_,i)=>'/comeback/'+i+'/')]);
function walk(dir=''){
  for(const entry of readdirSync(dir||'.',{withFileTypes:true})){
    const name=dir+entry.name;
    if(entry.isDirectory() && !entry.name.startsWith('.') && !['node_modules','assets','supabase','test-artifacts','engine-core','release-site'].includes(entry.name)){
      walk(name+'/');
    }else if(entry.name==='index.html'){
      const url='/'+dir, html=readFileSync(name,'utf8');
      const blocked=/<meta[^>]*name="robots"[^>]*noindex/i.test(html);
      assert.equal(blocked,privateRoutes.has(url),name+' index policy');
      if(blocked)continue;
      assert.ok(html.includes('rel="canonical" href="'+origin+url+'"'),name+' canonical');
      for(const [set,match] of [[titles,/<title>(.+?)<\/title>/],[descriptions,/<meta\s+name="description"\s+content="([^"]+)"/]]){
        const value=html.match(match)?.[1];
        assert.ok(value&&!set.has(value),name+' missing or duplicate metadata');
        set.add(value);
      }
      paths.push(url);
    }
  }
}
walk();
paths.sort();
assert.ok(paths.length>=59);
writeFileSync('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
  paths.map(p=>'  <url><loc>'+origin+p+'</loc></url>\n').join('')+'</urlset>\n');
writeFileSync('robots.txt','User-agent: *\nAllow: /\n\nSitemap: '+origin+'/sitemap.xml\n');
writeFileSync('_redirects','# Public pages only. Never rewrite missing JS, workers or WASM to HTML.\n'+
  paths.filter(p=>p!=='/').map(p=>p.slice(0,-1)+' '+p+' 301\n'+p+' '+p+'index.html 200\n').join(''));
console.log(paths.length+' static pages, unique metadata and crawlable canonical URLs');
