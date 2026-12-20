// A tap is the end of a turn. Read the elapsed time at the tap, independently of repaint cadence.
export function clock(seconds, bonus, now = () => performance.now()) {
  const left = [seconds * 1000, seconds * 1000];
  let side = 0,
    since = null,
    ended = false;
  function state() {
    const time = now(),
      shown = left.slice();
    if (since !== null) {
      shown[side] = Math.max(0, left[side] - Math.max(0, time - since));
      if (!shown[side]) {
        ended = true;
        since = null;
        left[side] = 0;
      }
    }
    return { left: shown, side, ended, running: since !== null, time };
  }
  function pause() {
    const s = state();
    left[side] = s.left[side];
    since = null;
  }
  return {
    state,
    pause,
    start() {
      if (!ended && since === null) since = now();
    },
    tap(n) {
      const s = state();
      if (!s.running || side !== n) return false;
      left[n] = s.left[n] + bonus * 1000;
      side = 1 - n;
      since = s.time;
      return true;
    },
  };
}
export function mountClock(root) {
  root.insertAdjacentHTML(
    "beforeend",
    `<div class="clock66">
 <button data-seat="1" disabled></button>
 <div class="controls"><button id="clockStart66" class="primary">Start</button><button id="clockReset66">Reset</button><output id="state66"></output></div>
 <button data-seat="0" disabled></button>
 <fieldset><legend>Time per player</legend><div class="controls">
 <label>Minutes<input type="number" value="5" min="0.5" max="180" step="0.5"></label>
 <label>Bonus seconds<input type="number" value="0" min="0" max="60"></label>
 </div><div class="controls presets66"></div>
 <small>White starts. Tap your clock after moving. The clock pauses when you leave this tool.</small></fieldset></div>`,
  );
  const [minutes, bonus] = root.querySelectorAll("input"),
    field = root.querySelector("fieldset"),
    toggle = root.querySelector("#clockStart66"),
    label = root.querySelector("output");
  const seats = [0, 1].map((i) =>
    root.querySelector('[data-seat="' + i + '"]'),
  );
  let timer,
    model,
    started = false;
  function paint() {
    const s = model.state();
    seats.forEach((b, i) => {
      const t = Math.ceil(s.left[i] / 100),
        mm = Math.floor(t / 600),
        ss = Math.floor((t % 600) / 10);
      b.textContent =
        mm +
        ":" +
        String(ss).padStart(2, "0") +
        (t < 100 ? "." + (t % 10) : "");
      b.disabled = !s.running || i !== s.side;
      b.classList.toggle("flag66", s.ended && s.side === i);
      b.setAttribute(
        "aria-label",
        (i ? "Black" : "White") + " " + b.textContent,
      );
    });
    toggle.textContent = s.running ? "Pause" : started ? "Resume" : "Start";
    toggle.disabled = s.ended;
    field.disabled = started;
    label.textContent =
      (s.side ? "Black" : "White") +
      (s.ended
        ? " ran out of time"
        : s.running
          ? " to move"
          : started
            ? " paused"
            : " starts");
    if (!s.running) clearInterval(timer);
  }
  function reset() {
    clearInterval(timer);
    started = false;
    if (![minutes, bonus].every((i) => i.value !== "" && i.checkValidity())) {
      toggle.disabled = true;
      label.textContent = "Enter valid times";
      return;
    }
    model = clock(+minutes.value * 60, +bonus.value);
    paint();
  }
  minutes.oninput = bonus.oninput = reset;
  for (const [m, s] of [
    [1, 0],
    [3, 2],
    [5, 0],
    [10, 0],
    [15, 10],
    [30, 0],
  ]) {
    const b = document.createElement("button");
    b.textContent = m + "+" + s;
    b.onclick = () => {
      minutes.value = m;
      bonus.value = s;
      reset();
    };
    root.querySelector(".presets66").append(b);
  }
  seats.forEach(
    (b, i) =>
      (b.onclick = () => {
        model.tap(i);
        paint();
      }),
  );
  toggle.onclick = () => {
    if (model.state().running) model.pause();
    else {
      model.start();
      started = true;
      clearInterval(timer);
      timer = setInterval(paint, 80);
    }
    paint();
  };
  root.querySelector("#clockReset66").onclick = () => {
    if (!started || confirm("Reset both clocks?")) reset();
  };
  function leave() {
    if (started) {
      model.pause();
      paint();
    }
  }
  window.addEventListener("visit", (e) => {
    if (e.detail !== root.id) leave();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) leave();
  });
  reset();
}
