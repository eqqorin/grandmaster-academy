const assert = require('node:assert/strict');

module.exports = async function checkDirectory(page, label) {
  const result = await page.evaluate(async () => {
    await document.fonts.ready;
    const shown = e => !!e.getClientRects().length;
    const blocks = [...document.querySelectorAll('footer,[role="contentinfo"],.gmFoot269')]
      .filter(el => shown(el) && !el.closest('dialog,article'));
    const directory = document.querySelector('footer.gmFoot269');
    if (!directory) return {count: blocks.length, missing: true};
    const box = directory.getBoundingClientRect();
    const links = [...directory.querySelectorAll('a')].filter(shown);
    const legal = directory.querySelector('.legal269');
    return {
      count: blocks.length,
      edge: Math.max(Math.abs(box.left), Math.abs(box.right - document.documentElement.clientWidth)),
      info: links.filter(a => a.origin === location.origin).map(a => a.pathname + a.search + a.hash),
      back: links.filter(a => a.hash === '#top' && document.getElementById('top')).length,
      profiles: links.filter(a => a.origin !== location.origin && a.target === '_blank' &&
        a.relList.contains('noopener') && a.relList.contains('noreferrer')).length,
      contained: links.every(a => {
        const r=a.getBoundingClientRect();
        return r.left>=box.left-1 && r.right<=box.right+1 && r.bottom<=box.bottom+1;
      }),
      aligned: Math.abs(legal.getBoundingClientRect().left -
        directory.querySelector('.gmFootLinks').getBoundingClientRect().left) <= 1
    };
  });
  assert.equal(result.count, 1, label+' visible site footer');
  assert.ok(!result.missing && result.edge<=1, label+' full-width footer '+JSON.stringify(result));
  assert.ok(result.contained && result.aligned, label+' aligned footer links');
  if (/\/(about|privacy|terms)\/$/.test(label)) assert.equal(result.back, 1, label+' back to top');
  assert.equal(result.profiles, 5, label+' social profiles');
  for(const path of ['/privacy/','/terms/','/cookies/','/about/','/contact/','/LICENSES.md']){
    assert.equal(result.info.filter(v=>v===path).length,1,label+' unique footer link '+path);
  }
};
