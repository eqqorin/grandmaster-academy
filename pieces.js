window.academyPiece = (ix, minimal) => {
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