function element(tag, text) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  return node;
}

export async function mountStats(root, rpc, token, authorized) {
  const section = element('section');
  section.className = 'statBlock116';
  const title = element('h3', 'Engine performance');
  const status = element('small', 'Loading engine practice games…');
  status.setAttribute('role','status');
  section.append(title, status);
  root.append(section);
  let rows;
  try { rows = await rpc('admin_engine_stats', {}, token); }
  catch {
    if (authorized()) status.textContent = 'Engine statistics unavailable.';
    else section.remove();
    return;
  }
  if (!section.isConnected || !authorized() || !Array.isArray(rows)) return section.remove();
  if (!rows.length) {
    status.textContent = 'No completed GM Academy engine practice games contributed yet.';
    return;
  }
  status.textContent = 'Engine perspective · student rating bands · estimated Elo is provisional. ACPL measures loss per scored bot move.';
  const select = element('select');
  select.setAttribute('aria-label','Student rating band');
  select.add(new Option('All rating bands',''));
  for (const min of [...new Set(rows.map(r => r.tier_min))].sort((a,b) => a-b)) {
    select.add(new Option(min + '–' + rows.find(r => r.tier_min === min).tier_max, String(min)));
  }
  const wrap = element('div');
  wrap.style.cssText = 'overflow-x:auto;max-width:100%;margin-top:.5rem';
  wrap.tabIndex = 0;
  wrap.setAttribute('role','region');
  wrap.setAttribute('aria-label','Engine results by version, persona and rating');
  const table = element('table');
  table.style.cssText = 'width:100%;font-variant-numeric:tabular-nums;white-space:nowrap;text-align:left;border-spacing:.7rem .45rem';
  const header = table.createTHead().insertRow();
  for (const name of ['Persona','Engine','Students','Games','Win','Draw','Loss','ACPL','Est. Elo']) {
    const th = element('th', name);
    th.scope = 'col';
    header.append(th);
  }
  const body = table.createTBody();
  const render = () => {
    body.replaceChildren();
    for (const r of rows) {
      if (select.value && select.value !== String(r.tier_min)) continue;
      const row = body.insertRow();
      const rates = [r.win_rate,r.draw_rate,r.loss_rate].map(n => (n*100).toFixed(1)+'%');
      for (const value of [r.bot_persona, r.engine_version.replace('gma-engine-',''),
        r.tier_min+'–'+r.tier_max, r.games,...rates,r.acpl ?? '—',r.estimated_elo]) {
        row.insertCell().textContent = String(value);
      }
    }
  };
  select.onchange = render;
  render();
  wrap.append(table);
  section.append(select,wrap);
}
