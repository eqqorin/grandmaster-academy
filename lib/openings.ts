type Entry = {eco: string, name: string, pgn: string};
type Move = {san: string};
const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';

export function buildLookup(entries: Entry[]) {
  const index = new Map<string, string>();
  let limit = 0;
  for (const {eco,name,pgn} of entries) {
    const sequence = pgn.replace(/\d+\.+\s*/g,'').trim().split(/\s+/);
    index.set(sequence.join(' '), eco+' · '+name);
    limit = Math.max(limit,sequence.length);
  }
  return (moves: Move[], initial: string, count = moves.length) => {
    if (!initial.startsWith(start+' ')) return '';
    let key = '', match = '';
    for (let i=0; i<Math.min(count,limit,moves.length); i++) {
      key += (i?' ':'')+moves[i].san;
      match = index.get(key) ?? match;
    }
    return match;
  };
}

let pending: Promise<ReturnType<typeof buildLookup>> | undefined;
const latest = new WeakMap<HTMLElement,symbol>();
export async function showOpening(node: HTMLElement, moves: Move[], initial: string, count = moves.length) {
  if (!node) return;
  const token = Symbol();
  latest.set(node,token);
  if (!count || !initial?.startsWith(start+' ')) {
    node.textContent = '';
    return;
  }
  try {
    pending ??= import('../library-data.js?v=76').then(m=>m.openings()).then(buildLookup)
      .catch(error=>{pending=undefined;throw error});
    const lookup = await pending;
    if (latest.get(node) === token) node.textContent = lookup(moves,initial,count);
  } catch {
    if (latest.get(node) === token) node.textContent = '';
  }
}
