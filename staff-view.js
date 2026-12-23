export const markup = `
            <details id="adminPanel" hidden>
              <summary><span class="seal116"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m3 6 5.5 5L12 4l3.5 7L21 6l-2.3 11H5.3zM6 20h12"/></svg></span><span>Admin dashboard</span><span class="close116">Close</span><i aria-hidden="true"></i></summary>
              <div class="workspace116">
                <div class="tabs116" role="tablist" aria-label="Admin sections">
                  <button type="button" role="tab" data-tab116="overview" id="overviewTab116" aria-selected="true" aria-controls="overview116" tabindex="0">Overview</button>
                  <button type="button" role="tab" data-tab116="beta" id="betaTab116" aria-selected="false" aria-controls="beta116" tabindex="-1">Beta<span id="pending116" hidden></span></button>
                  <button type="button" role="tab" data-tab116="inbox" id="inboxTab116" aria-selected="false" aria-controls="inbox116" tabindex="-1">Inbox</button>
                  <button type="button" role="tab" data-tab116="tools" id="toolsTab116" aria-selected="false" aria-controls="tools116" tabindex="-1">Tools</button>
                </div>
                <div id="overview116" role="tabpanel" aria-labelledby="overviewTab116">
                  <div class="bar116"><p id="adminStatus" role="status"></p><button type="button" id="adminRefresh"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 5v5h-5M4 19v-5h5M20 10a8.3 8.3 0 0 0-14.9-3M4 14a8.3 8.3 0 0 0 14.9 3"/></svg>Refresh</button></div>
                  <div id="adminStats"></div>
                  <div class="quick116">
                    <button type="button" data-open115="analytics"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 4v16h16M9 15v-4m5 4V5m5 10V8"/></svg><span>Player analytics<small>Usage and retention</small></span></button>
                    <button type="button" id="openFair126"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2 4 5v6q0 7 8 11 8-4 8-11V5Z M8 12l3 3 5-6"/></svg><span>Fair play<small>Reports and game checks</small></span></button>
                    <button type="button" id="goBeta116"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 3h6m-5 0v7l-6 9q-.6 2 2 2h12q2.6 0 2-2l-6-9V3M8 14h8"/></svg><span>Beta testing<small id="betaHint116">Review applications</small></span></button>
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
                <div id="beta116" role="tabpanel" aria-labelledby="betaTab116" hidden>
                  <div id="adminButtons115">
                    <button type="button" data-open115="beta"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 4v16h16M9 15v-4m5 4V5m5 10V8"/></svg><span>Beta dashboard<small>Registrations, feedback and payouts</small></span></button>
                  </div>
                  <div id="queue116"></div>
                </div>
                <div id="inbox116" role="tabpanel" aria-labelledby="inboxTab116" hidden>
                  <div class="bar116"><h3>Support inbox</h3><button type="button" id="refreshInbox"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 5v5h-5M4 19v-5h5M20 10a8.3 8.3 0 0 0-14.9-3M4 14a8.3 8.3 0 0 0 14.9 3"/></svg>Refresh</button></div>
                  <details id="ticketPanel">
                    <summary hidden>Open tickets</summary>
                    <div class="inboxFilter116" hidden><input id="searchTickets116" type="search" autocomplete="off" placeholder="Search tickets" aria-label="Search open tickets"><span id="ticketCount116" role="status"></span></div>
                    <div id="ticketNotice116" role="status"></div>
                    <div class="tickets65" id="ticketInbox"></div>
                  </details>
                </div>
                <div id="tools116" role="tabpanel" aria-labelledby="toolsTab116" hidden>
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
  <dialog id="fair126" class="shell115" aria-labelledby="fairTitle126"></dialog>
  <dialog id="admin115" class="shell115" aria-labelledby="adminHeading115"></dialog>
`;
