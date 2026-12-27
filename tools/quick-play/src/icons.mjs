const paths = {
  play: '<path fill="currentColor" stroke="none" d="M6 4Q6 2 8 3L21 11Q23 12 21 13L8 21Q6 22 6 20Z"/>',
  chart: '<path d="M3 3v18h18M7 15l4-5 4 3 6-8m-5 0h5v5"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  swords:
    '<path d="M3 3l4 1 12 12-3 3L4 7zM14 20l6-6m-2 4 4 4M14 7l3-3 4-1-1 4-3 3M9 14l-4 4m-1-4 6 6m-4-2-4 4"/>',
  puzzle: '<path d="M4 4h6a3 3 0 1 1 5 0h5v6a3 3 0 1 1 0 5v5h-6a3 3 0 1 0-5 0H4v-5a3 3 0 1 0 0-5Z"/>',
  clock: '<circle cx="12" cy="13.5" r="8"/><path d="M9 2h6m-3 0v3m0 8.5 3-3M18 7l2-2"/>',
  hour: '<path d="M5 2h14M5 22h14M7 2v4c0 3 2 4 5 6-3 2-5 3-5 6v4M17 2v4c0 3-2 4-5 6 3 2 5 3 5 6v4M7 19h10"/>',
  bolt: '<path d="m14 2-11 12h8l-1 8 11-13h-8z"/>',
  loop: '<path d="M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l3 2"/>',
  book: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
  signal: '<path stroke-width="3" d="M5 18v-2m6 2V9m6 9V4"/>',
}
export const icon = (name, size = 20) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' +
  paths[name] +
  '</svg>'
export const mark =
  '<svg aria-hidden="true" width="39" height="44" viewBox="0 0 44 48" fill="currentColor"><path fill-rule="evenodd" d="M8 39Q9 29 21 24L17 19 9 24 3 20 13 8 13 2 20 6C35 6 42 19 37 36L39 39H8ZM17 12l-4 3 4-1Zm9-1Q36 20 28 33L33 33Q38 17 26 11Z"/><path d="M5 41h36v4H5z"/></svg>'
