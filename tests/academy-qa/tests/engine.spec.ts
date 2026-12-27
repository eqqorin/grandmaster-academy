import { test, expect } from './site';
import { measureReview } from './meter';

test('P1 @public Stockfish 19 Lite demo position, real worker, no member data',async({page},info)=>{
  await page.goto('/demo/',{waitUntil:'domcontentloaded'});
  await expect(page.locator('#moves button').first()).toBeVisible();
  await page.locator('#first').click();
  await page.locator('#depth').selectOption('12');
  await expect(page.locator('#engineMode')).toHaveValue('lite');
  await measureReview(page,info,false);
});
