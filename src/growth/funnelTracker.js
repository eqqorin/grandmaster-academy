import { enabled } from '../../signals125.js?v=125';
import { project,publishable } from '../../config.js?v=warm1';

const key = 'gm-growth-tab';
const bits = new Map([['importer_used',1],['review_completed',2],['comeback_won',4],['share_clicked',8],['guest_converted',16]]);
// No session ID. Earlier milestones are a four-bit mask, bounded on both ends.
// Count a milestone once per UTC day in this tab, even across same-tab navigation.
export function track(event) {
  try {
    if (!bits.has(event)) return;
    if (!enabled()) { sessionStorage.removeItem(key); return; }
    const day = new Date().toISOString().slice(0,10);
    const previous = JSON.parse(sessionStorage.getItem(key) || 'null');
    const done = previous?.day === day ? previous.mask & 31 : 0;
    const flag = bits.get(event);
    if (done & flag) return;
    sessionStorage.setItem(key,JSON.stringify({day,mask:done | flag}));
    // No auth token, cookie, username, full URL, timestamp, slug or chess data.
    fetch(project + '/rest/v1/rpc/track_growth',{
      method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
      headers:{apikey:publishable,'Content-Type':'application/json'},keepalive:true,
      body:JSON.stringify({p_event:event,p_prior:done & 15})
    }).catch(()=>{});
  } catch { /* Storage restrictions or a network outage never block play. */ }
}
