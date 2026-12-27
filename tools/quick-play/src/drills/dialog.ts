import type { Chess } from 'chess.js'
import { Board } from '../board.ts'
import { play } from '../rules.ts'
import { color, piece, judge, pairCount, switchback, twin } from './rounds.ts'
import type { Rules, Moment, Round } from './rounds.ts'
import { theme } from './theme.ts'

function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '', cls = '') {
  const node = document.createElement(tag)
  node.textContent = text
  if (cls) node.className = cls
  parent.append(node)
  return node
}
function button(parent: HTMLElement, label: string, click: () => void, cls = '') {
  const b = add(parent, 'button', label, cls)
  b.type = 'button'
  b.onclick = click
  return b
}

// Pass the host's chess.js constructor so that opening practice doesn't load another copy.
export function openDrill(Rules: Rules, moments?: Moment[]) {
  if (document.getElementById('drill338')) return false
  const rounds: Round[] = []
  if (moments) {
    const seen = new Set<string>()
    for (const row of moments) {
      const key = row.fen.split(' ').slice(0, 4).join(' ')
      if (seen.has(key)) continue
      try {
        rounds.push(switchback(Rules, row))
        seen.add(key)
      } catch {
        continue
      }
      if (rounds.length === 3) break
    }
    if (!rounds.length) return false
  }
  let index = 0,
    stage = 0,
    clean = true,
    solved = false,
    score = 0
  const total = moments ? rounds.length : pairCount
  let round = rounds[0] ?? twin(Rules, 0)
  const lifetime = new AbortController(),
    { signal } = lifetime
  const dlg = add(document.body, 'dialog')
  dlg.id = 'drill338'
  const title = moments ? 'Switchback' : 'One Piece Apart'
  dlg.setAttribute('aria-label', title)
  add(dlg, 'style', theme)
  const head = add(dlg, 'div', '', 'd-head')
  add(head, 'strong', title)
  const close = button(head, '×', shutdown, 'd-close')
  close.setAttribute('aria-label', 'Close')
  const body = add(dlg, 'div', '', 'd-body')
  const grid = add(body, 'div', '', 'd-board')
  grid.role = 'grid'
  grid.setAttribute('aria-label', 'Training board')
  const copy = add(body, 'div', '', 'd-copy')
  const label = add(copy, 'div', '', 'd-label')
  const track = add(copy, 'div', '', 'd-track')
  track.setAttribute('aria-hidden', 'true')
  const heading = add(copy, 'h2'),
    prompt = add(copy, 'p')
  prompt.id = 'drillTask338'
  const moves = add(copy, 'div', '', 'd-moves')
  const note = add(copy, 'div', '', 'd-note')
  note.role = 'status'
  const ops = add(copy, 'div', '', 'd-ops')
  const help = add(
    dlg,
    'div',
    'Tap or drag a piece. Use arrow keys to move, Enter or Space to select and place. Escape clears a selection or closes practice.',
    'd-sr'
  )
  help.id = 'drillKeys338'
  grid.setAttribute('aria-describedby', prompt.id + ' ' + help.id)
  const announce = add(dlg, 'div', '', 'd-sr')
  announce.role = 'status'
  const promotion = add(dlg, 'dialog')
  promotion.setAttribute('aria-label', 'Promote your pawn')
  const choices = add(promotion, 'div', '', 'd-ops')
  for (const [value, name] of Object.entries({
    q: 'Queen',
    r: 'Rook',
    b: 'Bishop',
    n: 'Knight',
    cancel: 'Cancel',
  })) {
    button(choices, name, () => promotion.close(value))
  }
  const board = new Board(grid, announce, promotion, move, signal)
  function shutdown() {
    if (signal.aborted) return
    lifetime.abort()
    board.allowed = false
    board.clearDrag()
    promotion.onclose = null
    if (promotion.open) promotion.close('cancel')
    if (dlg.open) dlg.close()
    dlg.remove()
  }
  dlg.onclose = shutdown
  dlg.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && !promotion.open && grid.contains(e.target as Node) && board.selected)
        e.preventDefault()
    },
    true
  )
  // Keep keyboard input inside the board, including on the member review page.
  dlg.onkeydown = (e) => e.stopPropagation()
  for (const event of ['pagehide', 'liveStart', 'visit', 'quickReset338'])
    window.addEventListener(event, shutdown, { signal })
  const step = () => round.steps[stage]
  const result = (text: string, retry = false) => {
    note.toggleAttribute('data-try', retry)
    note.textContent = text
  }
  function progress() {
    label.textContent =
      (moments ? 'Moment ' : 'Pair ') +
      (index + 1) +
      ' of ' +
      total +
      ' · Step ' +
      (stage + 1) +
      ' of ' +
      round.steps.length
    track.replaceChildren()
    round.steps.forEach((_, i) =>
      add(track, 'i', '', i < stage || solved ? 'done' : i === stage ? 'now' : '')
    )
  }
  function start() {
    dlg.scrollTop = 0
    clean = true
    solved = false
    const s = step()
    progress()
    heading.textContent = s.title
    prompt.textContent = s.prompt
    moves.replaceChildren()
    ops.replaceChildren()
    result(color(s.board.turn()) + ' to move' + (s.board.inCheck() ? ' · In check' : ''))
    announce.textContent = ''
    board.set(s.board, true, s.board.turn() === 'b')
    button(ops, 'Hint', () => {
      clean = false
      result('Look at the ' + piece(s.answer) + ' on ' + s.answer.from + '.')
    })
    button(ops, 'Show move', () => {
      clean = false
      const line = new Rules(s.board.fen())
      play(line, s.answer.lan)
      finish(line, 'Shown · ' + s.answer.san)
    })
    if (!moments) button(ops, 'Skip pair', () => advance(true))
    // Use a fixed keyboard starting square so focus can't point to a solution.
    board.cursor = board.flipped ? 'e7' : 'e2'
    board.paint()
    if (dlg.open) board.focus(board.cursor)
  }
  function move(uci: string) {
    if (signal.aborted || solved) return
    const { pass, next, note } = judge(step(), uci, Rules)
    announce.textContent = ''
    if (pass) finish(next, note)
    else {
      clean = false
      board.set(step().board, true, board.flipped)
      result(note, true)
    }
  }
  function finish(position: Chess, feedback: string) {
    solved = true
    if (clean) score++
    progress()
    board.set(position, false, board.flipped)
    result(feedback)
    ops.replaceChildren()
    if (stage + 1 < round.steps.length) {
      const next = button(
        ops,
        moments ? 'Rewind' : stage === 0 ? 'Find the escape' : 'Find the new mate',
        () => {
          stage++
          start()
        },
        'd-primary'
      )
      next.focus({ preventScroll: true })
      return
    }
    heading.textContent = score === round.steps.length ? 'Perfect round' : 'Round complete'
    prompt.textContent = round.lesson
    const summary = score + ' of ' + round.steps.length + ' on the first try without help.'
    result(feedback + ' ' + summary)
    // Compare the recorded lines from the same orientation. The middle escape includes
    // the original check, so a player can inspect the exact difference.
    const labels = moments ? ['Reply', 'Repair'] : ['A', 'Escape', 'B']
    const views = round.steps.map((s, i) => {
      const b = button(moves, labels[i] + ' · ' + s.answer.san, () => {
        const g = new Rules(s.board.fen())
        play(g, s.answer.lan)
        board.set(g, false, round.steps.at(-1)!.board.turn() === 'b')
        views.forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
        result(labels[i] + ' · ' + s.answer.san + ' · ' + summary)
      })
      b.setAttribute('aria-pressed', String(i === stage && position.fen() === s.answer.after))
      return b
    })
    const next =
      index + 1 < total
        ? button(ops, moments ? 'Next moment' : 'Next pair', () => advance(false), 'd-primary')
        : button(ops, 'Finish', shutdown, 'd-primary')
    button(ops, 'Try again', () => {
      score = stage = 0
      start()
    })
    next.focus({ preventScroll: true })
  }
  function advance(skip: boolean) {
    index = (index + 1) % total
    score = stage = 0
    round = moments ? rounds[index] : twin(Rules, index)
    start()
    if (skip && !index) result('Back to pair 1 · ' + color(step().board.turn()) + ' to move')
  }
  try {
    start()
    dlg.showModal()
    board.focus(board.cursor)
    return true
  } catch (error) {
    shutdown()
    throw error
  }
}
