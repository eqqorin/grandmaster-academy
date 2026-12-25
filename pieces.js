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
// Original 48-unit silhouettes. Each family defines its own crown, foot and cut.
(() => {
  const families={
    spire:["Spire",.86,1.8,"M8 44L13 37H35L40 44Z","M9 10L18 19L24 4L30 19L39 10L33 28H15Z"],
    bastion:["Bastion",1.06,2.4,"M7 44V39H11V36H37V39H41V44Z","M9 9H14V17H20V6H28V17H34V9H39L34 28H14Z"],
    harbor:["Harbor",1,1.65,"M7 44Q6 36 17 36H31Q42 36 41 44Z","M14 28Q3 7 13 9Q19 9 19 18Q16 6 24 5Q32 6 29 18Q29 9 35 9Q45 7 34 28Z"],
    facet:["Facet",.98,2,"M6 42L15 35H33L42 42L38 45H10Z","M8 13L13 7L19 17L24 4L29 17L35 7L40 13L33 28H15Z"],
    ribbon:["Ribbon",.94,1.9,"M8 44Q7 40 14 39L11 36H37L34 39Q41 40 40 44Z","M9 7Q10 21 19 17L24 4L29 17Q38 21 39 7Q44 16 33 28H15Q4 16 9 7Z"]
  };
  window.academyFamilies=Object.fromEntries(Object.entries(families).map(([k,v])=>[k,v[0]]));
  const original=window.academyPiece, cache=new Map();
  const initial=window.academyBoardTheme?.read().piece;
  window.academyPiece=(ix,...args)=>{
    const style=document.body?.dataset.pieceStyle||initial;
    if(!Object.hasOwn(families,style))return original(ix,...args);
    const key=style+ix;
    if(!cache.has(key)){
      const [,width,weight,foot,crown]=families[style],dark=ix>=6;
      const ink=dark?'#f2eada':'#202531',fill=dark?'#202531':'#fffaf0';
      const sharp=style==='facet'||style==='bastion';
      const neck=sharp?'M11 38L17 30V20H31V30L37 38Z':'M11 38Q20 31 16 20H32Q28 31 37 38Z';
      const heads=[
        'M22 4H26V8H31V12H26V18H22V12H17V8H22ZM24 19C10 7 4 20 15 27H33C44 20 38 7 24 19Z',
        crown,
        sharp?'M24 4L36 19L30 27H18L12 19Z':'M24 4C16 11 7 20 18 27H30C41 20 32 11 24 4Z',
        'M11 23V7H17V13H21V7H27V13H31V7H37V23Z',
        sharp?'M11 37L23 24L12 28L7 22L17 12L15 5L24 10L31 9L38 21L37 37Z':'M11 37Q13 32 24 23L12 28L7 22L17 12L15 5L24 10Q40 9 37 37Z',
        sharp?'M24 10L33 19L24 28L15 19Z':'M24 10A8 8 0 1 1 23.99 10Z'
      ];
      const kind=ix%6;
      const details=['M24 19V25','M19 21L21 25M29 21L27 25','M29 12L23 20','M15 19H33','M18 17H20M27 14Q34 19 32 31','M19 27H29'];
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 48 48');svg.setAttribute('aria-hidden','true');svg.dataset.family=style;
      svg.innerHTML='<g transform="translate('+(24-24*width)+' 0) scale('+width+' 1)" fill="'+fill+'" stroke="#151923" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+weight+'">'+
        (kind===4?'':'<path d="'+neck+'"/>')+'<path d="'+heads[kind]+'"/><path d="'+foot+'"/>'+
        '<path fill="none" stroke="'+ink+'" d="'+details[kind]+(kind===4?'':'M17 29H31')+(style==='ribbon'?'M15 39Q24 34 33 39M15 39Q24 44 33 39':'M14 40H34')+'"/></g>';
      cache.set(key,svg);
    }
    return cache.get(key).cloneNode(true);
  };
})();

// K Q R B N P, then the same six in black. Local gradient IDs survive
// independent rendering in dialogs, detached views and multiple boards.
(() => {
  const legacy = window.academyPiece;
  const styles = window.academyCraft = {
    staunton: "Tournament Staunton", marble: "Royal Marble", wood: "Grandmaster Wood"
  };
  Object.assign(window.academyFamilies, styles);
  const palettes = {
    staunton: [["#fff","#fffdf5","#d4d3cc"],["#464956","#252735","#10111b"]],
    marble: [["#fffefa","#f8f0dc","#c3b49e"],["#697482","#323946","#111721"]],
    wood: [["#fff1d9","#f3dfc1","#bc8857"],["#895438","#3b2314","#23140f"]]
  };
  const heads = [
    "M20.7 3h3.6v4h4v3.3h-4v6h-3.6v-6h-4V7h4Z M14 26C1 15 13 9 22.5 18C32 9 44 15 31 26Z",
    "M12 26L5 11L15 19L14 8L20 17L22.5 5L25 17L31 8L30 19L40 11L33 26Z",
    "M10 7H16V13H20V7H25V13H29V7H35V18L30 22H15L10 18Z",
    "M22.5 7C17 12 6 20 16 27H29C39 20 28 12 22.5 7Z",
    "M11 35C12 29 22 26 23 20L15 24L11 28L6 25L8 20L15 12L14 6L20 9L23 5L25 9C35 11 39 24 36 35Z",
    "M18 24C10 19 14 10 22.5 10C31 10 35 19 27 24Z"
  ];
  const details = [
    "M22.5 18V24M12 17Q11 20 15 23M33 17Q34 20 30 23",
    "M13 24Q22 21 32 24", "M11 18H34M16 11V15M29 11V15",
    "M28 13L21 21M17 24H28", "M25 12Q34 17 32 31M16 16L18 15M10 23L11 22",
    "M17 17Q18 13 22 13"
  ];
  const initial = window.academyBoardTheme?.read().piece || "staunton";
  let serial = 0;
  window.academyPiece = (ix,...args) => {
    const style = document.body?.dataset.pieceStyle || initial;
    if (!Object.hasOwn(styles,style) || !(ix>=0 && ix<12)) return legacy(ix,...args);
    const black=ix>=6, k=ix%6, marble=style==="marble", wood=style==="wood";
    const [shine,mid,shade]=palettes[style][+black];
    const edge=wood?"#30190f":"#141824", accent=black?(wood?"#e3ae76":"#dce3ee"):edge;
    const id="finish233-"+(++serial);
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox","0 0 45 45");
    svg.setAttribute("aria-hidden","true");
    svg.dataset.family=style;
    svg.dataset.sculpt=ix;
    svg.dataset.man=(black?"b":"w")+"KQRBNP"[k];
    const y=[26,26,22,27,0,24][k], x=[14,12,15,16,0,18][k];
    const stem=k===4?"":marble?
      `M${x} ${y}H${45-x}L34 36H11Z`:
      `M${x} ${y}H${45-x}Q${43-x} 32 34 36H11Q${x+2} 32 ${x} ${y}Z`;
    const base=marble?"M10 35H35L38 40H7Z":wood?
      "M10 34H35V37Q39 37 38 41H7Q6 37 10 37Z":"M11 35H34Q38 35 38 41H7Q7 35 11 35Z";
    const crown=k===1?(marble?"M12 26L6 10L17 18L22.5 4L28 18L39 10L33 26Z":
      "M12 26Q8 14 5 11L15 19L14 8L20 17L22.5 5L25 17L31 8L30 19L40 11Q37 14 33 26Z"):heads[k];
    const beads=k===3?[[22.5,6]]:k===1&&!marble?[[5,11],[14,8],[22.5,5],[31,8],[40,11]]:[];
    svg.innerHTML=`<defs><linearGradient id="${id}" x2="1" y2=".24">
      <stop stop-color="${mid}"/><stop offset=".28" stop-color="${shine}"/>
      <stop offset=".55" stop-color="${mid}"/><stop offset=".91" stop-color="${shade}"/>
      <stop offset="1" stop-color="${shine}"/></linearGradient></defs>
      <g fill="url(#${id})" stroke="${edge}" stroke-width="${marble?1.3:1.65}" stroke-linejoin="round" stroke-linecap="round">
      ${stem?'<path d="'+stem+'"/>':""}<path d="${crown}"/>
      ${beads.map(([a,b])=>`<circle cx="${a}" cy="${b}" r="${k===3?2.6:1.95}"/>`).join("")}
      <path d="${base}"/>
      <path fill="none" stroke="${accent}" stroke-width="1.45" d="${details[k]} ${y?`M${x+1} ${y+1}H${44-x}`:""}"/>
      <path fill="none" stroke="${black?accent:"#fff"}" opacity=".75" stroke-width=".95" d="M11 36.7H34"/>
      ${wood?`<path fill="none" stroke="${accent}" opacity=".65" stroke-width=".8" d="M10 39H35 ${k===4?"M27 14Q32 22 29 32M24 26L19 32":"M18 30Q22 28 28 30M16 33Q22 31 29 33"}"/>`:""}</g>`;
    return svg;
  };
})();

// Academy Studio. Each profile has its own head cuts, plinth and finish.
// The diagrams and the serialized Chessground sprites use the same vectors.
(() => {
  const fallback=window.academyPiece;
  const catalog=window.academyStudioSets={
    sovereign:"Academy Sovereign", imperial:"Imperial Marble",
    artisan:"Artisan Rosewood", frost:"Tactical Glass"
  };
  Object.assign(window.academyFamilies,catalog);
  Object.assign(window.academyCraft,catalog);
  const finishes={
    sovereign:[["#fdfbf7","#fff","#e7d7b9","#2c251d","#986c34"],
               ["#24272e","#45474c","#191b20","#111317","#dfae77"]],
    imperial:[["#ffffff","#ffffff","#dfe4ea","#272e38","#758395"],
              ["#282c33","#3a3f47","#181a1f","#101217","#d2dbe9"]],
    artisan:[["#f2d7ad","#ffebc9","#c79461","#442112","#986037"],
             ["#4a1c17","#78372a","#27100e","#230d0a","#e8b37e"]],
    frost:[["#dbf6ff","#ffffff","#a2dcec","#123650","#387c9e"],
           ["#102c56","#215381","#06142e","#041025","#93eaff"]]
  };
  // K Q R B N P. The knight's rein and eye are cut separately.
  const shapes={
    sovereign:[
      "M20.6 3H24.4V6H28V9H24.4V14C35 5 43 16 32 26L30 28Q30 32 35 35H10Q15 32 15 28L13 26C2 16 10 5 20.6 14V9H17V6H20.6Z",
      "M6 12L15 20L14 8L20 18L22.5 6L25 18L31 8L30 20L39 12L33 27Q31 31 35 35H10Q14 31 12 27Z",
      "M9 7H15V13H19.5V7H25.5V13H30V7H36V18L31 22L32 31L35 35H10L13 31L14 22L9 18Z",
      "M22.5 7C19 11 6 20 16 26Q19 31 10 35H35Q26 31 29 26C39 20 26 11 22.5 7Z",
      "M10 35C12 28 23 27 23 18L18 23L14 24L11 28Q6 28 5 23L10 16L13 12L15 11L14 5L21 9L24 5L26 10C36 12 39 24 36 35Z",
      "M9 38Q9 34 14 31Q18 28 18 24A8 8 0 1 1 27 24Q27 28 31 31Q36 34 36 38V40H9Z"
    ],
    imperial:[
      "M21 3H24V6H28V9H24V15Q35 7 37 17Q37 22 31 26H29Q28 32 35 35H10Q17 32 16 26H14Q8 22 8 17Q10 7 21 15V9H17V6H21Z",
      "M6 11Q14 23 14 9Q19 23 22.5 5Q26 23 31 9Q31 23 39 11L32 26H30Q29 32 35 35H10Q16 32 15 26H13Z",
      "M8 8H15V12H19V8H26V12H30V8H37V17L32 20V23H30L32 32L35 35H10L13 32L15 23H13V20L8 17Z",
      "M22.5 7C21 12 7 16 14 25L17 27Q18 32 10 35H35Q27 32 28 27L31 25C38 16 24 12 22.5 7Z",
      "M10 35Q11 30 18 27Q24 24 23 18L19 23L14 24Q10 31 6 25Q4 23 8 19L13 12L16 10L15 4L21 8Q37 7 38 28L35 27L36 35Z",
      "M11 40V36L14 34Q19 32 18 26L16 24L18 23A7.5 7.5 0 1 1 27 23L29 24L27 26Q26 32 31 34L34 36V40Z"
    ],
    artisan:[
      "M21 3H24V6H28V9H24V13C35 5 41 17 32 24Q37 27 30 29Q30 33 35 35H10Q15 33 15 29Q8 27 13 24C4 17 10 5 21 13V9H17V6H21Z",
      "M6 12Q17 26 14 9Q21 26 22.5 6Q24 26 31 9Q28 26 39 12L32 25Q36 28 30 29Q30 33 35 35H10Q15 33 15 29Q9 28 13 25Z",
      "M9 8H16V13H20V8H25V13H29V8H36V17Q36 21 30 22Q28 31 35 35H10Q17 31 15 22Q9 21 9 17Z",
      "M22.5 8Q5 19 16 25Q11 28 17 29Q17 33 10 35H35Q28 33 28 29Q34 28 29 25Q40 19 22.5 8Z",
      "M10 35Q11 30 17 28Q25 25 23 18Q20 24 14 24Q10 30 6 26Q4 24 8 19L14 11L16 10L15 5L21 9L24 6Q36 10 37 23L34 22Q38 29 35 35Z",
      "M10 40Q8 35 14 34Q18 31 18 27Q13 25 18 23A7.4 7.4 0 1 1 27 23Q32 25 27 27Q27 31 31 34Q37 35 35 40Z"
    ],
    frost:[
      "M21 4H24V8H28V11H24V17L32 12L38 18L31 28L34 35H11L14 28L7 18L13 12L21 17V11H17V8H21Z",
      "M6 10L17 19L22.5 5L28 19L39 10L31 29L34 35H11L14 29Z",
      "M10 8H16V14H20V8H25V14H29V8H35V18L30 22L34 35H11L15 22L10 18Z",
      "M22.5 5L33 20L27 28L34 35H11L18 28L12 20Z",
      "M10 35L23 22V18L11 27L5 23L15 11L15 5L29 10L36 22L35 35Z",
      "M11 40V36L19 24A7.5 7.5 0 1 1 26 24L34 36V40Z"
    ]
  };
  let serial=0;
  const initial=window.academyBoardTheme?.read().piece||'sovereign';
  window.academyPiece=(ix,...args)=>{
    const style=document.body?.dataset.pieceStyle||initial;
    if(!Object.hasOwn(catalog,style)||!(ix>=0&&ix<12))return fallback(ix,...args);
    const black=ix>=6,k=ix%6,glass=style==='frost',wood=style==='artisan',stone=style==='imperial';
    const [mid,light,dark,edge,rim]=finishes[style][+black];
    const id='studio234-'+(++serial),line=black?rim:edge;
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 45 45');
    svg.setAttribute('aria-hidden','true');
    Object.assign(svg.dataset,{family:style,sculpt:ix,man:(black?'b':'w')+'KQRBNP'[k]});
    const foot=glass?'M11 35H34L38 40H7Z':stone?'M10 35H35V37L38 38V41H7V38L10 37Z':
      wood?'M10 35H35Q39 36 37 38Q40 41 36 41H9Q5 41 8 38Q6 36 10 35Z':'M10 35H35L38 39V41H7V39Z';
    const cuts=[
      glass?'M22.5 17V24M14 28H31':'M22.5 14V22M13 26Q22.5 23 32 26M16 29Q22.5 27 29 29',
      glass?'M14 28H31':'M13 26Q22.5 22 32 26M15 29Q22.5 26 30 29',
      'M10 18H35M15 22H30M14 31H31',
      glass?'M28 13L21 21M18 28H27':'M28 13L21 21M16 26Q22.5 24 29 26',
      'M16 16L18 15M9 23L10 22M25 12Q34 17 32 31',
      glass?'M13 36H32':'M18 24Q22.5 26 27 24'
    ][k];
    const beads=glass?[]:k===1?[[6,12],[14,9],[22.5,6],[31,9],[39,12]]:k===3?[[22.5,6]]:[];
    const detail=wood?'M12 38H33M17 32Q22 30 28 32':stone?
      'M18 33L19 29M22.5 33V28M27 33L26 29':glass?'M13 37H32':'M12 37H33';
    svg.innerHTML=`<defs><linearGradient id="${id}" x2="1" y2="${glass?1:.16}">
      <stop stop-color="${mid}"/><stop offset=".28" stop-color="${light}"/>
      <stop offset=".53" stop-color="${mid}"/><stop offset=".91" stop-color="${dark}"/>
      <stop offset="1" stop-color="${black?rim:light}"/></linearGradient>
      <clipPath id="${id}-cut"><path d="${shapes[style][k]}"/></clipPath></defs>
      <g fill="url(#${id})" fill-opacity="${glass?.84:1}" stroke="${edge}" stroke-width="${glass?1.65:1.8}" stroke-linejoin="round" stroke-linecap="round">
      <path d="${shapes[style][k]}"/>
      <g clip-path="url(#${id}-cut)" stroke="none">
      ${glass?'<path fill="#fff" opacity=".3" d="M6 4H40L5 34Z"/>':stone?
      '<path fill="none" stroke="'+rim+'" opacity=".28" stroke-width=".6" d="M8 31L17 20L23 18L28 11L36 7M17 20L18 16M20 40L25 32L34 29"/>':
      '<path fill="'+rim+'" opacity=".21" d="M5 35L38 29V36H5Z"/>'}</g>
      ${beads.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="${k===3?2.6:2}" stroke-width="1.45"/>`).join('')}
      ${k===5?'':'<path d="'+foot+'"/>'}
      <path d="${cuts}" fill="none" stroke="${line}" stroke-width="${k===3||k===4?2:1.4}"/>
      <path d="${k===5?'M18 16Q19 13 22 13M14 37H31':k===4?'M12 37H33M26 17Q31 22 29 31':detail}" fill="none" stroke="${rim}" stroke-width="1.05"/>
      ${style==='sovereign'&&k<2?'<path fill="'+rim+'" stroke="none" d="M19.5 20L22.5 22L25.5 20L22.5 17Z"/>':''}</g>`;
    return svg;
  };
})();

// Keep an artwork-independent identifier on every Academy set.
(() => {
  const render=window.academyPiece;
  window.academyPiece=(slot,...args)=>{
    const svg=render(slot,...args);
    if(svg)svg.dataset.slot=slot;
    return svg;
  };
})();
