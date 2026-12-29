import { bindSupportInbox } from './inbox291.js';
import { bindDiscord } from "./discord-admin.js?v=218";
import { bindDashboard } from "./admin116.js?v=218";

// Static markup only. No session or server data is interpolated.
const markup = `<details id="adminPanel" hidden>
              <summary><span class="seal116"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m3 6 5.5 5L12 4l3.5 7L21 6l-2.3 11H5.3zM6 20h12"/></svg></span><span>Admin dashboard</span><span class="close116">Close</span><i aria-hidden="true"></i></summary>
              <div class="workspace116">
                <div class="tabs116" role="tablist" aria-label="Admin sections">
                  <button type="button" role="tab" data-tab116="overview" id="overviewTab116" aria-selected="true" aria-controls="overview116" tabindex="0">Overview</button>
                  <button type="button" role="tab" data-tab116="inbox" id="inboxTab116" aria-selected="false" aria-controls="inbox116" tabindex="-1">Feedback</button>
                  <button type="button" role="tab" data-tab116="tools" id="toolsTab116" aria-selected="false" aria-controls="tools116" tabindex="-1">Tools</button>
                </div>
                <div id="overview116" role="tabpanel" aria-labelledby="overviewTab116">
                  <div class="bar116"><p id="adminStatus" role="status"></p><button type="button" id="adminRefresh"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 5v5h-5M4 19v-5h5M20 10a8.3 8.3 0 0 0-14.9-3M4 14a8.3 8.3 0 0 0 14.9 3"/></svg>Refresh</button></div>
                  <div id="adminStats"></div>
                  <div class="quick116">
                    <button type="button" data-open115="analytics"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 4v16h16M9 15v-4m5 4V5m5 10V8"/></svg><span>Player analytics<small>Usage and retention</small></span></button>
                    <button type="button" id="openFair126"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2 4 5v6q0 7 8 11 8-4 8-11V5Z M8 12l3 3 5-6"/></svg><span>Fair play<small>Reports and game checks</small></span></button>
                  </div>
                  <details id="server130">
                    <summary>Server performance</summary>
                    <div id="serverBody130" role="status"></div>
            <h4>Live performance · This tab</h4>
            <div class="grid130" id="metrics196"></div>
            <small>Last 120 samples per metric, since sign-in. Confirmation measures the server response or verified broadcast, not the opponent’s screen. Frame rate is sampled during movement.</small>
                    <button type="button" id="serverRefresh130">Refresh server data</button>
                  </details>
                  <div id="breakdown116"></div>
                  <small class="hint116">Online counts include activity in the past 90 seconds. Live games include private matches.</small>
                </div>
                <div id="inbox116" role="tabpanel" aria-labelledby="inboxTab116" hidden>
                  <div class="bar116"><h3>User Feedback</h3><button type="button" id="refreshInbox"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 5v5h-5M4 19v-5h5M20 10a8.3 8.3 0 0 0-14.9-3M4 14a8.3 8.3 0 0 0 14.9 3"/></svg>Refresh</button></div>
                  <details id="publicInbox291">
                    <summary>Website support messages</summary>
                    <small role="status"></small><div></div>
                    <button type="button" hidden>Load more messages</button>
                  </details>
                  <details id="ticketPanel">
                    <summary hidden>User Feedback</summary>
                    <div class="tabs116" role="tablist" aria-label="Ticket status">
                      <button type="button" role="tab" data-feedback="open" aria-controls="ticketResults" aria-selected="true">Open</button>
                      <button type="button" role="tab" data-feedback="resolved" aria-controls="ticketResults" aria-selected="false" tabindex="-1">Resolved</button>
                      <button type="button" role="tab" data-feedback="all" aria-controls="ticketResults" aria-selected="false" tabindex="-1">All Feedback</button>
                    </div>
                    <small>Tickets expire 90 days after submission or resolution.</small>
                    <div role="tabpanel" id="ticketResults" aria-label="Open" tabindex="0">
                    <div class="inboxFilter116" hidden><input id="searchTickets116" type="search" autocomplete="off" placeholder="Search loaded tickets" aria-label="Search loaded tickets"><span id="ticketCount116" role="status"></span></div>
                    <div id="ticketNotice116" role="status"></div>
                    <div class="tickets65" id="ticketInbox"></div>
                    <button type="button" id="moreTickets" hidden>Load more</button>
                    </div>
                  </details>
                </div>
                <div id="tools116" role="tabpanel" aria-labelledby="toolsTab116" hidden>
                  <button type="button" id="openReti">Réti practice</button><span role="status" id="retiNotice"></span>
                  <button type="button" id="broadcast118">Send announcement</button>
                  <button id="host117" type="button" hidden data-club117="session">Schedule Founder’s Challenge</button>
                  <button type="button" id="moderation68"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14"/></svg>Review creator lessons</button>
                  <details id="pickMetrics"><summary><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 10V5h5a3 3 0 0 1 6 0h5v5a3 3 0 0 1 0 6v5h-5a3 3 0 0 0-6 0H3v-5a3 3 0 0 0 0-6z"/></svg>Daily Three participation</summary>
                    <p id="metric67" role="status"></p><button type="button" id="refresh67">Refresh participation</button>
                  </details>
                  <details id="discord116"><summary><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-6 3 1-3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM7 9h10m-10 4h6"/></svg>Discord updates</summary></details>
                </div>
              </div>
            </details>
<button type="button" data-jump202="adminPanel" hidden>Open dashboard</button>
<dialog id="admin115" class="shell115" aria-labelledby="adminHeading115"></dialog>
<dialog id="fair126" class="shell115" aria-labelledby="fairTitle126"></dialog>`;
export function createDashboard() {
  const template = document.createElement("template");
  template.innerHTML = markup;
  const nodes = [...template.content.children];
  const [panel, shortcut, analytics, fair] = nodes;
  return {
    panel,
    mount() {
      nodes.forEach((node,i)=>(globalThis.academyViews ?? document).getElementById("slot218-"+(i+1)).after(node));
      for(const dialog of [analytics,fair])window.academyViews?.registerDialog(dialog,()=>panel.isConnected && !panel.hidden);
    },
    bind() {
      const training = panel.querySelector('#openReti');
      const notice = panel.querySelector('#retiNotice');
      let session;
      panel.addEventListener('clearDashboard', () => {
        session?.abort();
        notice.textContent = '';
        training.disabled = false;
      });
      training.onclick = async () => {
        if (panel.hidden || !panel.isConnected || window.inMatch || training.disabled) return;
        session?.abort();
        session = new AbortController();
        const {signal} = session;
        training.disabled = true;
        notice.textContent = '';
        try {
          const {openReti} = await import('./reti-practice.js');
          if (!signal.aborted) await openReti(panel, signal);
        } catch {
          if (!signal.aborted) notice.textContent = 'Could not open practice. Refresh the dashboard and retry.';
        } finally {
          if (!signal.aborted) training.disabled = false;
        }
      };
      bindDiscord();
      bindDashboard();
      bindSupportInbox(panel);
      shortcut.hidden=false;
      shortcut.onclick=()=>{
        if(panel.hidden || window.inMatch)return;
        panel.open=true;
        panel.querySelector("summary").focus({preventScroll:true});
        panel.scrollIntoView({block:"start"});
      };
    },
    remove() {
      panel.hidden=true;
      panel.open=false;
      for(const detail of panel.querySelectorAll("details[open]"))detail.open=false;
      for(const dialog of [analytics,fair]){
        if(dialog.open)dialog.close();
        dialog.replaceChildren();
      }
      for(const id of ["adminStats","adminStatus","breakdown116","metric67","serverBody130"])
        panel.querySelector("#"+id).replaceChildren();
      for(const node of nodes)node.remove();
    }
  };
}
