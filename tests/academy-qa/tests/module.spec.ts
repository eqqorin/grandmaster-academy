import { test, expect, prod } from './site';
import { reviewFixture } from './offline';
import { measureReview } from './meter';

test('P1 @module isolated seven-ply Game Review with real Lite worker',async({page},info)=>{
  const root=process.env.QA_SOURCE;
  if(!root)throw Error('Use QA_SOURCE pointing to a trusted local GM Academy checkout');
  const html=reviewFixture(root);
  const issues:string[]=[];
  page.on('pageerror',e=>issues.push(e.message));
  await page.route(prod+'/qa-review.html',r=>r.fulfill({contentType:'text/html',body:html}));
  await page.goto('/qa-review.html');
  await page.locator('#reviewPGN').fill('[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0');
  await page.locator('#depth').selectOption('8');
  await page.locator('#trainingSide').selectOption('w');
  await expect(page.locator('#reviewEngine132')).toHaveValue('lite');
  await measureReview(page,info,true);
  await expect(page.locator('#reviewRows')).toContainText('Qxf7');
  expect(issues).toEqual([]);
});
