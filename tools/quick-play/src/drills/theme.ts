export const theme = `
#drill338, #drill338 * {box-sizing:border-box}
#drill338 {
  --pine:#105844; --ink:#142923; --cream:#fafaf6;
  position:fixed; inset:0; margin:auto; padding:0; border:0; border-radius:20px;
  max-height:96dvh; max-width:100vw; width:min(95vw,920px); color:var(--ink);
  background:var(--cream); font:500 16px/1.45 DM,system-ui,sans-serif;
  box-shadow:0 24px 88px #051d1866; overscroll-behavior:contain; overflow:auto;
  text-align:left; color-scheme:light;
}
#drill338::backdrop {background:#081f1ad4}
#drill338 [hidden] {display:none!important}
#drill338 .d-head,#drill338 .d-ops {display:flex;align-items:center;gap:8px}
#drill338 .d-head {justify-content:space-between;padding:13px 24px;border-bottom:1px solid #d4dfd5}
#drill338 .d-head strong {font:600 clamp(23px,3.2vw,31px)/1.1 Reader,Georgia,serif;letter-spacing:-.035em}
#drill338 .d-ops {flex-wrap:wrap}
#drill338 button {border-radius:10px;border:1px solid #bacdc3;background:transparent;color:var(--pine);font:inherit;font-size:15px;font-weight:700;letter-spacing:normal;min-height:44px;min-width:44px;padding:8px 15px;box-shadow:none;cursor:pointer;touch-action:manipulation;white-space:normal}
#drill338 button:not([data-square]):is(:hover,[aria-pressed=true]) {background:#e1eee7}
#drill338 button.d-primary {background:var(--pine);color:white;border-color:var(--pine)}
#drill338 button.d-primary:hover {background:#0a4535}
#drill338 button:focus-visible {outline:3px solid #115bae;outline-offset:2px}
#drill338 .d-close {font-size:26px;line-height:1;padding:0;border-color:transparent}
#drill338 .d-body {display:grid;grid-template-columns:minmax(0,1.47fr) minmax(276px,1fr);align-items:center;gap:clamp(24px,4vw,48px);padding:24px 32px 28px 24px}
#drill338 .d-copy {min-width:0;overflow-wrap:anywhere}
#drill338 .d-label {font-size:12px;font-weight:800;letter-spacing:.11em;color:var(--pine);text-transform:uppercase}
#drill338 .d-track {display:flex;gap:4px;margin:9px 0 18px}
#drill338 .d-track i {flex:1;height:4px;background:#d6e0d7;border-radius:3px}
#drill338 .d-track .now {background:#be7924}
#drill338 .d-track .done {background:var(--pine)}
#drill338 h2 {color:var(--ink);font:600 clamp(27px,3.8vw,40px)/1.05 Reader,Georgia,serif;letter-spacing:-.04em;margin:0 0 12px;text-align:left}
#drill338 p {color:var(--ink);font:inherit;margin:0 0 16px}
#drill338 .d-note {padding:12px 14px;background:#e7f0ea;color:#184d3a;border-radius:10px;margin-bottom:16px;font-size:15px;min-height:46px}
#drill338 .d-note[data-try] {background:#fbebd3;color:#763d10}
#drill338 .d-moves {margin-bottom:14px;display:flex;flex-wrap:wrap;gap:5px}
#drill338 .d-moves:empty {display:none}
#drill338 .d-moves button {font-size:14px;padding:7px 10px}
#drill338 .d-moves [aria-pressed=true] {border-color:var(--pine);box-shadow:inset 0 -2px var(--pine)}
#drill338 .d-sr {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
#drill338 .d-board {width:100%;aspect-ratio:1;overflow:hidden;border-radius:10px;display:grid;grid-template-rows:repeat(8,minmax(0,1fr));touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;box-shadow:0 0 0 1px #14382d26}
#drill338 [role=row] {display:grid;grid-template-columns:repeat(8,minmax(0,1fr))}
#drill338 button[data-square] {all:unset;display:block;position:relative;box-sizing:border-box;width:100%;height:100%;background:#f5ecd8;color:#345542;touch-action:none;cursor:pointer}
#drill338 [data-square].dark {background:#587b67;color:white}
#drill338 [data-square][aria-disabled=true] {cursor:default}
#drill338 [data-square]:focus-visible {outline:3px solid #124894;outline-offset:-3px;box-shadow:inset 0 0 0 5px white}
#drill338 [data-square]::before,#drill338 [data-square]::after {position:absolute;font:700 clamp(9px,1.25vw,11px)/1 system-ui;pointer-events:none}
#drill338 [data-rank]::before {content:attr(data-rank);top:3px;left:2px}
#drill338 [data-file]::after {content:attr(data-file);right:3px;bottom:2px}
#drill338 [data-square] span,#drill338 .dragged {display:grid;place-items:center;height:100%;pointer-events:none}
#drill338 svg {width:92%;height:92%;overflow:visible}
#drill338 .d-board .last {box-shadow:inset 0 0 0 80px #fce15b70}
#drill338 .d-board .check {background:radial-gradient(#e4543f,#ffc191)}
#drill338 .d-board .selected {box-shadow:inset 0 0 0 4px #ab5d00,inset 0 0 0 80px #ffce65b5}
#drill338 .dest span::before {content:'';position:absolute;border-radius:50%;width:33%;height:33%;background:#143627a6;box-shadow:0 0 0 1px #ffffffe0}
#drill338 .dest:not([data-piece='']) span::before {width:94%;height:94%;border:4px solid #13392da8;background:none}
#drill338 .picked svg {opacity:.3}
#drill338 .dragged {position:fixed;top:0;left:0;height:auto;aspect-ratio:1;z-index:10;filter:drop-shadow(0 6px 5px #143c3044)}
#drill338 dialog {margin:auto;background:var(--cream);color:var(--ink);border-radius:14px;padding:18px;max-width:92vw;border:1px solid #648377}
@media(max-width:735px) {
  #drill338 {width:min(100vw,490px);border-radius:14px}
  #drill338 .d-head {padding:5px 12px 5px 16px}
  #drill338 .d-body {display:flex;flex-direction:column;gap:16px;padding:12px 8px 16px}
  #drill338 .d-board {max-width:min(100%,max(304px,52dvh))}
  #drill338 .d-copy {width:100%;padding:0 8px}
  #drill338 .d-track {margin:5px 0 10px}
  #drill338 h2 {font-size:26px;margin-bottom:5px}
  #drill338 p,#drill338 .d-moves {margin-bottom:10px}
  #drill338 .d-note {margin-bottom:10px;padding:10px;min-height:0}
}
@media(max-width:400px) and (max-height:680px) {
  #drill338 {max-height:100dvh;font-size:14px;line-height:1.25}
  #drill338 .d-head {padding-block:0}
  #drill338 .d-body {padding-block:6px;gap:8px}
  #drill338 .d-copy {padding:0 3px}
  #drill338 .d-track {margin:3px 0 5px}
  #drill338 h2 {font-size:22px;margin-bottom:2px}
  #drill338 .d-note,#drill338 p {margin-bottom:6px}
  #drill338 .d-note {font-size:14px;padding:6px 10px}
  #drill338 .d-ops button {font-size:14px;padding:6px 10px}
}
@media(forced-colors:active) {
  #drill338 .d-board,#drill338 .dragged {forced-color-adjust:none}
  #drill338 .d-track i {border-bottom:3px solid GrayText}
  #drill338 .d-track .now,#drill338 .d-track .done {border-color:Highlight}
}
`
