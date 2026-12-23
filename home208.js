// Keep the preview inside the first phone screen without locking dashboard scroll.
(() => {
  const dash = document.getElementById("dashboard62");
  const stage = dash?.querySelector(".playStage184");
  if (!stage) return;
  const deck = dash.querySelector(".deck78");
  const card = stage.closest(".play78");
  const preview = stage.querySelector(".preview184");
  let frame = 0;
  function layout() {
    frame = 0;
    if (!dash.clientWidth) return;
    const coach = document.getElementById("coach124");
    const stacked = getComputedStyle(preview).gridRowStart === "2";
    if (coach) {
      if (stacked && coach.parentElement !== card) card.append(coach);
      if (!stacked && coach.parentElement === card) deck.before(coach);
    }
    if (!stacked) {
      preview.style.removeProperty("--reserved208");
      return;
    }
    const nav = document.querySelector("nav.royal-bottom");
    if (nav) sizes.observe(nav);
    const top = preview.getBoundingClientRect().top + window.scrollY;
    const footer = nav?.offsetHeight || 64;
    // Reserve the bottom file labels, allowing for the rank gutter on the left.
    const reserved = Math.ceil(top + footer + 12);
    preview.style.setProperty("--reserved208", reserved + "px");
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(layout);
  }
  const sizes = new ResizeObserver(schedule);
  sizes.observe(dash);
  sizes.observe(stage.querySelector(".quickEntry79"));
  new MutationObserver(schedule).observe(dash, {childList:true});
  window.addEventListener("resize", schedule);
  window.addEventListener("visit", schedule);
  window.addEventListener("load", schedule);
  layout();
})();
