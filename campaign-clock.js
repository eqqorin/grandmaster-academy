// One scored finish per event and puzzle. Replays never run a second clock.
export function campaignClock(root, state) {
  const readout = root.querySelector("time");
  const bar = root.querySelector("progress");
  const note = root.querySelector("[role=status]");
  let job, claim, start, wall, expired, eligible;
  function elapsed() {
    return Math.floor(Math.max(0, performance.now() - start, Date.now() - wall));
  }
  function stop() {
    clearInterval(job);
    job = undefined;
  }
  function locked(record, replay) {
    stop();
    claim = null;
    root.dataset.done = "true";
    root.dataset.urgent = "false";
    bar.hidden = true;
    readout.textContent = (record.ms / 1000).toFixed(3) + "s";
    const result = (record.onTime ?? !!record.bonus) ? "On time" : record.assisted ? "Assisted" : "Over time";
    note.textContent = (replay ? "Practice only · " : "") + "Time locked · " + result;
  }
  function update() {
    if (!claim || expired) return;
    const left = Math.max(0, 30000 - elapsed());
    const seconds = Math.ceil(left / 1000);
    readout.textContent = "0:" + String(seconds).padStart(2, "0");
    bar.value = left / 1000;
    root.dataset.urgent = String(seconds <= 5);
    if (left === 0) {
      expired = true;
      stop();
      note.textContent = "Time’s up. Finish to record your solve.";
    }
  }
  return {
    begin(event, id) {
      stop();
      claim = null;
      root.hidden = !event;
      if (!event) return;
      claim = "speed:" + event + ":" + id;
      const record = state.questClaims?.[claim];
      if (record) return locked(record, true);
      expired = false;
      eligible = true;
      start = performance.now();
      wall = Date.now();
      bar.hidden = false;
      root.dataset.done = "false";
      note.textContent = "First solve counts · 30 seconds";
      update();
      job = setInterval(update, 100);
    },
    invalidate() {
      if (!claim) return;
      eligible = false;
      note.textContent = "Assisted · Practice only";
    },
    finish(assisted) {
      if (!claim) return false;
      state.questClaims ||= {};
      const previous = state.questClaims[claim];
      if (previous) {
        locked(previous, true);
        return false;
      }
      const ms = elapsed();
      const helped = assisted || !eligible;
      const onTime = !expired && ms < 30000 && !helped;
      const record = {ms, assisted:helped, onTime};
      state.questClaims[claim] = record;

      locked(record, false);
      return onTime;
    },
    visibility(visible) {
      stop();
      if (visible && claim && !expired) {
        update();
        if (!expired) job = setInterval(update, 100);
      }
    },
  };
}
