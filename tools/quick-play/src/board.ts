import type { Chess, Square, PieceSymbol, Color } from 'chess.js'

// Original monochrome silhouettes. The two colors use opposite keylines on every square.
const shapes: Record<PieceSymbol, [string, string]> = {
  p: [
    'M15 37C15 32 20 30 20 24C14 19 17 11 22 10C27 9 31 15 28 21L26 24C26 30 31 32 31 37Z',
    'M18 25H28',
  ],
  r: [
    'M10 36L14 31L15 17L11 14V7H16V11H20V7H26V11H30V7H35V14L31 17L32 31L36 36Z',
    'M12 14H34M15 18H31M14 31H32',
  ],
  b: [
    'M9 37C11 32 18 34 19 28C7 24 17 12 23 8C29 12 39 24 27 28C28 34 35 32 37 37Z',
    'M18 28H28M16 24Q23 21 30 24M26 13L21 20M23 5V8',
  ],
  n: [
    'M10 37C10 31 15 27 20 24Q22 21 21 18L11 25L6 22L8 17L15 10L14 5L20 8C33 8 39 21 35 37Z',
    'M24 12Q34 19 30 32M15 15L17 14M10 21L11 20M15 34H31',
  ],
  q: [
    'M8 13L14 19L15 9L20 18L23 7L26 18L31 9L32 19L38 13L32 27L31 32L35 37H11L15 32L14 27Z',
    'M14 27Q23 24 32 27M15 31Q23 28 31 31',
  ],
  k: [
    'M10 37L15 32V28C7 24 6 8 20 16L23 20L26 16C40 8 39 24 31 28V32L36 37Z',
    'M23 4V26M19 8H27M15 28Q23 24 31 28M15 32Q23 28 31 32',
  ],
}
const names = { k: 'king', q: 'queen', b: 'bishop', n: 'knight', r: 'rook', p: 'pawn' }
const color = (c: Color) => (c === 'w' ? 'White' : 'Black')
function svg(type: PieceSymbol, c: Color) {
  const white = c === 'w',
    fill = white ? '#fffefa' : '#19211f',
    ink = white ? '#19211f' : '#fff8e4'
  const [body, line] = shapes[type]
  const jewels =
    type === 'q'
      ? [
          [8, 12],
          [15, 8],
          [23, 6],
          [31, 8],
          [38, 12],
        ]
      : type === 'b'
        ? [[23, 6]]
        : []
  const silhouette =
    '<path d="' +
    body +
    '"/>' +
    jewels.map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="2.1"/>').join('') +
    '<path d="M10 36H36L38 40H8Z"/>'
  return (
    '<svg viewBox="0 0 46 46" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round"><g fill="' +
    fill +
    '" stroke="#151f1c" stroke-width="1.95">' +
    silhouette +
    '</g><path fill="none" stroke="' +
    ink +
    '" stroke-width="' +
    (white ? 1.85 : 1.4) +
    '" d="' +
    line +
    '"/>' +
    (type === 'k' && !white ? '<path d="M23 4V16M19 8H27" stroke="#151f1c" stroke-width="3"/>' : '') +
    '</svg>'
  )
}
type Drag = { id: number; at: Square; x: number; y: number; start: number; ghost?: Element }
export class Board {
  el: HTMLElement
  cells = new Map<Square, HTMLButtonElement>()
  order: Square[] = []
  chess!: Chess
  selected?: Square
  drag?: Drag
  released?: { x: number; y: number; time: number }
  allowed = false
  flipped = false
  onmove: (move: string) => void
  cursor: Square = 'e2'
  announce: HTMLElement
  promo: HTMLDialogElement
  constructor(
    el: HTMLElement,
    announce: HTMLElement,
    promo: HTMLDialogElement,
    onmove: (move: string) => void,
    lifetime?: AbortSignal
  ) {
    this.el = el
    this.announce = announce
    this.promo = promo
    this.onmove = onmove
    el.addEventListener('pointerdown', (e) => this.down(e))
    el.addEventListener('pointermove', (e) => this.move(e))
    el.addEventListener('pointerup', (e) => this.up(e))
    el.addEventListener('pointercancel', (e) => this.release(e))
    el.addEventListener('lostpointercapture', (e) => this.release(e))
    el.addEventListener('keydown', (e) => this.keys(e))
    el.addEventListener('click', (e) => {
      // Chromium can follow pointerup with a zero-detail touch click.
      // Consume only the matching pointer echo, preserving virtual clicks.
      const last = this.released
      this.released = undefined
      if (e.detail === 0) {
        if (last && performance.now() - last.time < 500 &&
            Math.hypot(e.clientX - last.x, e.clientY - last.y) < 2) return
        const sq = this.square(e.target)
        if (sq) this.choose(sq)
      }
    })
    window.addEventListener('blur', () => this.clearDrag(), { signal: lifetime })
  }
  square(target: EventTarget | null) {
    return (
      target instanceof Element
        ? target.closest<HTMLButtonElement>('button[data-square]')?.dataset.square
        : undefined
    ) as Square | undefined
  }
  layout() {
    this.cells.clear()
    this.order = []
    this.el.replaceChildren()
    for (let r = 0; r < 8; r++) {
      const row = document.createElement('div')
      row.role = 'row'
      for (let i = 0; i < 8; i++) {
        const file = 'abcdefgh'[this.flipped ? 7 - i : i],
          rank = String(this.flipped ? r + 1 : 8 - r),
          sq = (file + rank) as Square
        const cell = document.createElement('div')
        cell.role = 'gridcell'
        const b = document.createElement('button')
        b.type = 'button'
        b.dataset.square = sq
        b.className = (r + i) % 2 ? 'dark' : 'light'
        if (!i) b.dataset.rank = rank
        if (r === 7) b.dataset.file = file
        b.append(document.createElement('span'))
        cell.append(b)
        row.append(cell)
        this.cells.set(sq, b)
        this.order.push(sq)
      }
      this.el.append(row)
    }
  }
  set(game: Chess, allowed = true, flipped = false) {
    this.clearDrag()
    if (this.promo.open) this.promo.close('cancel')
    if (!this.cells.size || this.flipped !== flipped) {
      this.flipped = flipped
      this.cursor = flipped ? 'e7' : 'e2'
      this.layout()
    }
    this.chess = game
    this.selected = undefined
    this.allowed = allowed && !game.isGameOver()
    if (
      this.allowed &&
      !this.el.contains(document.activeElement) &&
      game.get(this.cursor)?.color !== game.turn()
    ) {
      this.cursor = game.moves({ verbose: true })[0]?.from ?? this.cursor
    }
    const last = game.history({ verbose: true }).at(-1)
    for (const [sq, b] of this.cells) {
      const p = game.get(sq)
      const id = p ? p.color + p.type : ''
      if (b.dataset.piece !== id) {
        b.dataset.piece = id
        // Only hard-coded chess paths are inserted, never notation or user text.
        b.firstElementChild!.innerHTML = p ? svg(p.type, p.color) : ''
      }
      b.classList.toggle('last', sq === last?.to || sq === last?.from)
      b.classList.toggle('check', !!(p?.type === 'k' && p.color === game.turn() && game.inCheck()))
      b.setAttribute('aria-disabled', String(!this.allowed))
    }
    this.paint()
  }
  paint() {
    const moves = this.selected ? this.chess.moves({ square: this.selected, verbose: true }) : []
    for (const [sq, b] of this.cells) {
      const p = this.chess.get(sq)
      const legal = moves.some((m) => m.to === sq)
      b.classList.toggle('selected', this.selected === sq)
      b.classList.toggle('dest', legal)
      b.tabIndex = this.cursor === sq ? 0 : -1
      b.setAttribute(
        'aria-label',
        sq +
          ' ' +
          (p ? color(p.color) + ' ' + names[p.type] : 'empty') +
          (legal ? ', legal destination' : '')
      )
      b.setAttribute('aria-pressed', String(sq === this.selected))
    }
  }
  focus(sq: Square) {
    this.cells.get(this.cursor)!.tabIndex = -1
    this.cursor = sq
    const b = this.cells.get(sq)!
    b.tabIndex = 0
    b.focus({ preventScroll: true })
    const scroller = this.el.parentElement!
    if (scroller.scrollWidth > scroller.clientWidth)
      b.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }
  keys(e: KeyboardEvent) {
    const sq = this.square(e.target)
    if (!sq) return
    const i = this.order.indexOf(sq)
    const map: Record<string, number> = {
      ArrowLeft: i % 8 ? i - 1 : i,
      ArrowRight: i % 8 === 7 ? i : i + 1,
      ArrowUp: i >= 8 ? i - 8 : i,
      ArrowDown: i < 56 ? i + 8 : i,
      Home: i - (i % 8),
      End: i - (i % 8) + 7,
    }
    if (Object.hasOwn(map, e.key)) {
      e.preventDefault()
      this.focus(this.order[map[e.key]])
    } else if (e.key === 'Escape') {
      this.selected = undefined
      this.paint()
      this.announce.textContent = 'Selection cleared.'
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (!e.repeat) this.choose(sq)
    }
  }
  choose(to: Square) {
    if (!this.allowed) return
    this.focus(to)
    const from = this.selected
    if (from && from !== to) {
      const legal = this.chess.moves({ square: from, verbose: true }).filter((m) => m.to === to)
      if (legal.length) {
        this.selected = undefined
        this.paint()
        if (legal.length > 1) {
          this.promo.returnValue = 'cancel'
          this.promo.onclose = () => {
            const choice = this.promo.returnValue
            if (/^[qrbn]$/.test(choice) && this.allowed) this.onmove(from + to + choice)
          }
          this.promo.showModal()
        } else this.onmove(from + to)
        return
      }
    }
    const p = this.chess.get(to)
    this.selected = p?.color === this.chess.turn() && from !== to ? to : undefined
    this.announce.textContent = this.selected
      ? 'Selected ' +
        to +
        '. Legal destinations: ' +
        ([...new Set(this.chess.moves({ square: to, verbose: true }).map((m) => m.to))].join(', ') ||
          'none') +
        '.'
      : from && from !== to
        ? 'Illegal move. Try again.'
        : 'Selection cleared.'
    this.paint()
  }
  down(e: PointerEvent) {
    const sq = this.square(e.target)
    if (!this.allowed || !e.isPrimary || e.button !== 0 || !sq || this.drag || this.promo.open) return
    e.preventDefault()
    this.focus(sq)
    this.drag = { id: e.pointerId, at: sq, start: e.timeStamp, x: e.clientX, y: e.clientY }
    this.el.setPointerCapture(e.pointerId)
  }
  move(e: PointerEvent) {
    const d = this.drag
    if (!d || d.id !== e.pointerId || e.timeStamp < d.start) return
    if (!d.ghost) {
      if (
        Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5 ||
        this.chess.get(d.at)?.color !== this.chess.turn()
      )
        return
      const b = this.cells.get(d.at)!
      const ghost = b.firstElementChild!.cloneNode(true) as HTMLElement
      ghost.className = 'dragged'
      ghost.style.width = b.getBoundingClientRect().width + 'px'
      const layer = this.el.closest('dialog') ?? document.body
      layer.append(ghost)
      b.classList.add('picked')
      d.ghost = ghost
      this.selected = d.at
      this.paint()
    }
    ;(d.ghost as HTMLElement).style.transform =
      'translate3d(' + e.clientX + 'px,' + e.clientY + 'px,0) translate(-50%,-50%)'
  }
  clearDrag() {
    const d = this.drag
    if (!d) return
    this.drag = undefined
    d.ghost?.remove()
    this.cells.get(d.at)?.classList.remove('picked')
    if (this.el.hasPointerCapture(d.id)) this.el.releasePointerCapture(d.id)
  }
  release(e: PointerEvent) {
    if (this.drag?.id === e.pointerId && e.timeStamp >= this.drag.start) this.clearDrag()
  }
  up(e: PointerEvent) {
    const d = this.drag
    if (!d || e.pointerId !== d.id || e.timeStamp < d.start) return
    const to = this.square(document.elementFromPoint(e.clientX, e.clientY))
    this.released = { x: e.clientX, y: e.clientY, time: performance.now() }
    this.clearDrag()
    if (to && (d.at === to || d.ghost)) this.choose(to)
    else {
      this.selected = undefined
      this.paint()
    }
  }
}
