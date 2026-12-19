// One deadline for the full line. Use elapsed time even if the tab is suspended.
export function campaignClock(root, state) {
  const readout = root.querySelector("time");
  const bar = root.querySelector("progress");
  const note = root.querySelector("[role=status]");
  let job, claim, start, wall, closed = true, eligible = false;
  function elapsed() {
    return Math.max(0, performance.now() - start, Date.now() - wall);
  }
  function stop() {
    clearInterval(job);
    job = undefined;
  }
  function update() {
    if (closed) return;
    const left = Math.max(0, 30000 - elapsed());
    const seconds = Math.ceil(left / 1000);
    readout.textContent = "0:" + String(seconds).padStart(2, "0");
    bar.value = left / 1000;
    root.dataset.urgent = String(seconds <= 5);
    if (left === 0) {
      closed = true;
      stop();
      note.textContent = eligible ? "Time’s up. Keep solving or retry for speed." : "Time’s up. Keep solving.";
    }
  }
  return {
    begin(id) {
      stop();
      closed = !id;
      root.hidden = closed;
      if (closed) return;
      claim = "speed:" + id;
      eligible = !state.questClaims?.[claim];
      start = performance.now();
      wall = Date.now();
      root.dataset.done = "false";
      note.textContent = eligible ? "Clean solve · +5 XP" : "Speed bonus already earned";
      update();
      job = setInterval(update, 100);
    },
    invalidate() {
      if (closed) return;
      eligible = false;
      note.textContent = "Retry for a clean solve";
    },
    finish(assisted) {
      update();
      stop();
      if (closed) return false;
      closed = true;
      root.dataset.done = "true";
      root.dataset.urgent = "false";
      if (assisted || !eligible || state.questClaims?.[claim]) return false;
      state.questClaims ||= {};
      state.questClaims[claim] = true;
      state.bonus = (state.bonus || 0) + 5;
      note.textContent = "Speed bonus · +5 XP";
      return true;
    },
    visibility(visible) {
      stop();
      if (visible && !closed) {
        update();
        if (!closed) job = setInterval(update, 100);
      }
    },
  };
}
