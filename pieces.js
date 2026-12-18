window.academyPiece = (ix, minimal) => {
  const ns = "http://www.w3.org/2000/svg",
    svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 48 48");
  const paths = [
    "M24 5v12 M18 11h12 M15 21Q9 14 17 14Q24 14 24 22Q24 14 31 14Q39 14 33 21L29 32H19Z",
    "M9 13L17 22L24 10L31 22L39 13L32 32H16Z M9 9h.1 M24 5h.1 M39 9h.1",
    "M12 9H18V15H21V9H27V15H30V9H36V20L31 24V32H17V24L12 20Z",
    "M24 6Q37 17 30 24L27 32H21L18 24Q11 17 24 6Z M26 12L21 20",
    "M14 32Q15 25 24 20L17 23L10 19L20 9L22 5L27 10Q38 15 35 32Z M20 15h.1",
    "M24 7A7 7 0 1 1 24 21A7 7 0 1 1 24 7Z M20 22H28L32 32H16Z",
  ];
  let p = document.createElementNS(ns, "path");
  p.setAttribute("d", paths[ix % 6] + " M15 33H33L37 39V42H11V39Z");
  p.setAttribute("fill", ix < 6 ? "var(--whitepiece)" : "var(--blackpiece)");
  p.setAttribute("stroke", ix < 6 ? "#292929" : "#b9a98a");
  p.setAttribute("stroke-width", minimal ? "1" : "1.7");
  p.setAttribute("stroke-linejoin", "round");
  p.setAttribute("stroke-linecap", "round");
  svg.append(p);
  return svg;
};
