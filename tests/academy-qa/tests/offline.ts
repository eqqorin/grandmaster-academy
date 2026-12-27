import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Route } from 'playwright/test';

// Replay selected unmodified source files from a trusted local checkout. No external fallback.
export function offline(route:Route,origin:string,source:string) {
  const req=route.request(), url=new URL(req.url());
  if(url.origin!==origin||req.method()!=='GET')return route.abort('blockedbyclient');
  const pathname=url.pathname.slice(1)+(url.pathname.endsWith('/')?'index.html':'');
  if(!/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:js|mjs|html|css|wasm|tsv|webp|png|svg|woff2)$/.test(pathname))
    return route.fulfill({status:404,body:''});
  const path=resolve(source,pathname);
  return existsSync(path)?route.fulfill({path}):route.fulfill({status:404,body:''});
}

export function reviewFixture(source:string) {
  const shell=readFileSync(resolve(source,'member220.html'),'utf8');
  const a=shell.indexOf('<section id="gameReview" class="hidden">');
  const b=shell.indexOf('<section class="hidden" id="paths">',a);
  if(a<0||b<a)throw Error('Unknown member template layout');
  const module=shell.slice(a,b).replace('id="gameReview" class="hidden"','id="gameReview"');
  const css=['base122','academy122','features123','workspace140','learning244','studio264','comparison266','workspace269'];
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    ${css.map(p=>'<link rel="stylesheet" href="/'+p+'.css">').join('')}
    </head><body><button hidden id="reviewCurrent"></button>
    <select hidden id="pv84"><option value="1">1</option></select>
    ${module}
    <script>window.academyLocalProfile='qa-synthetic';
      window.openingPieceNames={k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'};
      window.glyph=Object.fromEntries(Array.from('KQRBNPkqrbnp',(k,i)=>[k,String.fromCodePoint(9812+i)]));
    </script>
    <script src="/mate.js"></script><script src="/review.js"></script></body></html>`;
}
