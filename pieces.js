const heritagePiece = (ix, minimal) => {
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
 svg.setAttribute("viewBox","0 0 48 48");svg.setAttribute("aria-hidden","true");
 const black=ix>=6,fill=black?"#303030":"#faf9f5",stroke="#202020",detail=black?"#d4d4d4":"#333";
 const shapes=[
 '<path d="M22 4h4v5h5v4h-5v6h-4v-6h-5V9h5z"/><path d="M24 20C14 10 7 20 13 27l5 8h12l5-8c6-7-1-17-11-7z"/><path d="M24 20v13" fill="none" stroke="DETAIL"/>',
 '<path d="M9 14l7 8 8-11 8 11 7-8-7 20H16z"/><circle cx="8" cy="11" r="3"/><circle cx="16" cy="10" r="3"/><circle cx="24" cy="6" r="3"/><circle cx="32" cy="10" r="3"/><circle cx="40" cy="11" r="3"/>',
 '<path d="M10 7h7v6h4V7h6v6h4V7h7v12l-6 5v10H16V24l-6-5z"/><path d="M11 19h26M16 24h16" fill="none" stroke="DETAIL"/>',
 '<circle cx="24" cy="6" r="3"/><path d="M24 10C12 19 11 24 17 29l4 3-5 3h16l-5-3 4-3c6-5 5-10-7-19z"/><path d="M27 15l-7 9" fill="none" stroke="DETAIL" stroke-width="2.5"/>',
 '<path d="M13 35c1-10 8-13 13-18l-8 6-5-2-5-5 12-9 1-5 6 5c12 3 15 14 9 28z"/><path d="M28 10c7 6 8 14 4 22M10 16l5 1" fill="none" stroke="DETAIL"/><circle cx="21" cy="13" r="1.5" fill="DETAIL" stroke="none"/>',
 '<circle cx="24" cy="13" r="8"/><path d="M18 21h12l-2 5c0 4 3 7 7 9H13c4-2 7-5 7-9z"/>'
 ];
 svg.innerHTML='<g fill="'+fill+'" stroke="'+stroke+'" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round">'+shapes[ix%6].replaceAll("DETAIL",detail)+'<path d="M15 34h18l3 5H12z"/><path d="M12 39h24l4 4v2H8v-2z"/><path d="M13 39h22" fill="none" stroke="'+detail+'" stroke-width="1"/></g>';
 return svg;
};
// Academy Staunton. One silhouette per type, with separate light and dark inlays.
// No external artwork, gradient IDs or network requests in the drag path.
(() => {
  const shapes = [
    // King
    '<path d="M24 3v12M19 7h10" stroke-width="3.5"/><path d="M24 22C15 10 3 14 7 24c1.6 4 6.5 7 7 11h20c.5-4 5.4-7 7-11 4-10-8-14-17-2Z"/><path d="M24 11q-9 6 0 17 9-11 0-17Z"/><path d="M11 20q-2 4 5 9m21-9q2 4-5 9M24 15v8" class="shine"/><path d="M13 31q11-4 22 0" class="inlay"/>',
    // Queen
    '<path d="M13 35 5 13l11 10-2-14 7.6 12L24 6l2.4 15L34 9l-2 14 11-10-8 22Z"/><path d="M12 29q12-4 24 0M13 32q11-4 22 0" class="inlay"/><circle cx="5" cy="12" r="2.6"/><circle cx="14" cy="8.5" r="2.6"/><circle cx="24" cy="6" r="2.7"/><circle cx="34" cy="8.5" r="2.6"/><circle cx="43" cy="12" r="2.6"/>',
    // Rook
    '<path d="M13 35c3-4 3-10 3-13L9 17V7h7v6h5V7h6v6h5V7h7v10l-7 5c0 3 0 9 3 13Z"/><path d="M10 17h28M16 22h16m-18 9h20" class="inlay"/><path d="M20 25v3" stroke-width="3" class="shine"/>',
    // Bishop
    '<circle cx="24" cy="6" r="3"/><path d="M24 9C19 13 10 18 13 26q1 3 6 5l-5 4h20l-5-4q5-2 6-5c3-8-6-13-11-17Z"/><path d="m30 14-8 9" class="inlay" stroke-width="3"/><path d="M16 28q8-3 16 0m-14 3q6-2 12 0" class="inlay"/><path d="M18 22q.6-3 4-5" class="shine"/>',
    // Knight
    '<path d="M15 37q0-6 7-11 4-3 4-7-2 4-8 5l-4 5q-2 2-5 0l-3-3q-1-1 0-3l8-11 4-2 1-6 5 4V4l6 5Q42 14 40 37Z"/><path d="M28 12q10 7 8 21M9 26l2 .4" class="inlay"/><path d="M22 32q8-5 8-11" class="shine"/><path d="m15 17 4-3q.4 5-4 3" stroke-width="1" class="eye"/><circle cx="10" cy="22.7" r="1.1" class="ink"/>',
    // Pawn
    '<path d="M12 38c0-6 6.7-9 7.4-15H17q-3-2 .2-4h2.1a7.5 7.5 0 1 1 9.4 0h2.1q3.2 2 .2 4h-2.4c.7 6 7.4 9 7.4 15Z"/><path d="M18 22h12" class="inlay"/><path d="M20.5 13q0-3 3-4M20 32l2-4" class="shine"/>'
  ];
  // The inlays sit inside the silhouettes. All 12 templates remain self-contained
  // when cloned onto another board, into a drag preview or into an exported SVG.
  const facets = [
    "M36 17Q43 20 36 27L34 29 30 28Q36 24 36 17ZM25 14Q30 19 25 25Z",
    "M41 17 37 27 31 26ZM33 15 32 26 28 25ZM24 12 26 25H24Z",
    "M28 23H31L32 30H27ZM35 8H38V16H34ZM15 18H35L31 21H29Z",
    "M29 16Q38 24 32 27L27 26Q31 23 29 16Z",
    "M31 12Q39 18 39 32L37 32Q37 20 31 12ZM27 20Q28 25 23 28L18 32Q21 28 24 26ZM19 19 16 22 13 26 10 28Z",
    "M28 8A6.5 6.5 0 0 1 24 19L21 18Q29 16 28 8ZM24 23 27.5 23Q28 27 33 34L27 33Q27 28 24 23Z"
  ];
  const templates = new Map();
  window.academyPiece = (ix, minimal=false, classic=false) => {
    if (minimal || classic) return heritagePiece(ix,minimal);
    if (!templates.has(ix)) {
      const black=ix>=6, type=ix%6, ink=black?"#f7ede1":"#17151d";
      const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
      svg.setAttribute("viewBox","0 0 48 48");
      svg.setAttribute("aria-hidden","true");
      const plinth = type===5
        ? '<path d="M12 36q12-3 24 0l2 4q2 4-2 4H12q-4 0-2-4Z"/><path d="M13 39q11-2 22 0" class="inlay"/>'
        : '<path d="M12 34q12-3 24 0l1 4q4 1 4 5l-1 1H8l-1-1q0-4 4-5Z"/><path d="M11 38q13-2.6 26 0" class="inlay"/>';
      const baseFacet = type===5 ? "M27 37H34L37 43H30Z" : "M27 34L35 35 36 38 39 42 39 43H31Z";
      const shade = d => '<path stroke="none" fill="'+(black?'#070612':'#9d8f89')+'" opacity="'+(black?'.64':'.42')+'" d="'+d+'"/>';
      const art=(shapes[type]+shade(facets[type])+plinth+shade(baseFacet))
        .replaceAll('class="inlay"', 'fill="none" stroke="'+ink+'"')
        .replaceAll('class="ink"', 'stroke="none" fill="'+ink+'"')
        .replaceAll('class="shine"', 'stroke="'+(black?"#888499":"#d5cdc5")+'" fill="none"')
        .replaceAll('class="eye"', 'stroke="'+ink+'" fill="'+(black?"#d6b2ff":"#512b7b")+'"');
      svg.innerHTML='<g stroke="#14131a" stroke-width="2.05" stroke-linejoin="round" stroke-linecap="round" fill="'+(black?"#2b2936":"#fffdf7")+'">'+art+'</g>';
      svg.setAttribute("data-sculpt",ix);
      templates.set(ix,svg);
    }
    return templates.get(ix).cloneNode(true);
  };
})();
