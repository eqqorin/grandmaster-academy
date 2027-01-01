const assert=require('node:assert/strict');
module.exports=async function checkOpening(page,fit){
  const {Chess}=await import('../assets/chess.mjs');
  for(const [width,height] of [[390,844],[1440,900]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>page('explorer'));
    await page.locator('#reset66').click();
    const find=page.getByLabel('Find an opening from here');
    await find.fill('not-an-opening-123');
    await page.getByText(/No matching line from here/).waitFor();
    await find.fill('Italian Game');
    const suggestion=page.locator('#explorer .find350 button').first();
    await suggestion.waitFor();
    await fit('Opening search '+width);
    await suggestion.click();
    await page.locator('#explorer #moves66 button').nth(4).waitFor();
    const fen=await page.locator('#fen66').inputValue();
    const sequence=await page.locator('#moves66 button:not(.branch66)').allTextContents();
    assert.deepEqual(sequence.slice(0,5),['e4','e5','Nf3','Nc6','Bc4']);
    await page.locator('#bridge66').getByRole('button',{name:'Analyze',exact:true}).click();
    await page.locator('#analysisBoard #board66').waitFor();
    assert.equal(await page.locator('#fen66').inputValue(),fen);
    assert.deepEqual(await page.locator('#moves66 button:not(.branch66)').allTextContents(),sequence);
    await page.locator('#prev66').click();
    const previous=await page.locator('#fen66').inputValue();
    assert.notEqual(previous,fen);
    // The new analysis replaces the loading message above the return button.
    // Check the completed result for this position before clicking below it.
    const line=page.locator('#analysisBoard #insight66 button.engineLine123').first();
    await line.waitFor({state:'visible'});
    const move=await line.getAttribute('data-move');
    const legal=new Chess(previous).moves({verbose:true});
    assert.ok(legal.some(candidate=>candidate.lan===move),'Illegal Crownforge suggestion '+move);
    assert.equal(await page.locator('#fen66').inputValue(),previous);
    await page.getByRole('button',{name:'Back to explorer'}).click();
    await page.locator('#explorer #board66').waitFor();
    assert.equal(await page.locator('#fen66').inputValue(),fen);
    await fit('Opening restored '+width);
    await page.evaluate(()=>page('home'));
  }
  console.log('PASS opening search and analysis history on phone and desktop');
};
