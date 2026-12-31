import { practice,readyBoard } from './board.js';
const host = document.querySelector('#practice');
const {fen,first,goal} = host.dataset;
try {
  await readyBoard();
  practice(host,fen,{firstMove:first,goal});
} catch {
  host.textContent = 'The board could not load. Try refreshing or open the example line below.';
}
