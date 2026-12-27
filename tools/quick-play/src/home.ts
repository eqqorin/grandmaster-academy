import { hosted, playLink } from './edge.ts'
import { Chess } from 'chess.js'
import { Board } from './board.ts'
import { Engine, review } from './engine.ts'
import { GuestSession } from './guestSession.ts'
import { clocks, dayNumber, daily, play, replay, remaining, resultText } from './rules.ts'
import type { Clock, Feed, Game, RequestMessage, Side } from './rules.ts'
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const btn = (id: string) => el<HTMLButtonElement>(id)
const show = (id: string, on = true) => (el(id).hidden = !on)
const text = (id: string, s: string) => {
  if (el(id).textContent !== s) el(id).textContent = s
}
function action(parent: string, label: string, fn: () => void) {
  const b = document.createElement('button')
  b.textContent = label
  b.type = 'button'
  b.onclick = fn
  el(parent).append(b)
  show(parent)
  return b
}
const say = (s: string) => text('message', s)
const fail = (s = '') => {
  text('error', s)
  show('error', !!s)
}
const session = new GuestSession(),
  engine = new Engine()
const board = new Board(el('board'), el('announcement'), el('promotion'), move)
const host = el('play'),
  reviewDialog = el<HTMLDialogElement>('review')
const initial = () => replay(['e2e4', 'e7e5', 'g1f3', 'b8c6'])
let game = initial()
let view: 'lobby' | 'puzzle' | 'queued' | 'online' | 'engine' | 'review' | 'done' = 'lobby'
let wire: WebSocket | ReturnType<typeof playLink> | undefined,
  live: Game | undefined,
  side: Side = 'w',
  offset = 0,
  revision = 0
let pending: Clock | undefined,
  joined: Clock | undefined,
  started = 0,
  afterCancel = false
let myDay = dayNumber(),
  attempts = 0,
  epoch = 0,
  offline = false
let challenge: Partial<Record<Clock, number>> = {}
let lastPractice: Chess | undefined
// Retry only on this board, for the original seat, before the daily puzzle changes.
let waitingMate: { guest: string; day: number; move: string; sentOn: number } | undefined
const busy = () => view === 'online' || view === 'queued' || !!pending
const isOpen = () => wire?.readyState === WebSocket.OPEN
function emit(m: RequestMessage) {
  if (!isOpen()) {
    fail('Reconnecting. Try again in a moment.')
    return false
  }
  wire!.send(JSON.stringify(m))
  return true
}
function jump() {
  host.focus({ preventScroll: true })
  host.scrollIntoView({ block: 'nearest', behavior: 'instant' })
}
async function practice(button: HTMLButtonElement, moments?: import('./drills/rounds.ts').Moment[]) {
  const ticket = revision
  const path = '/quick/drills338.js'
  button.disabled = true
  const active = () => revision === ticket && !busy() && button.isConnected && !reviewDialog.open
  try {
    const { openDrill } = (await import(path)) as typeof import('./drills/dialog.ts')
    if (!active()) return
    button.disabled = false
    button.focus({ preventScroll: true })
    if (!openDrill(Chess, moments)) fail('No matching practice line. Try another game.')
  } catch {
    if (active()) fail('Practice could not load. Check your connection and try again.')
  } finally {
    button.disabled = false
  }
}
function resetUI(next: typeof view) {
  window.dispatchEvent(new Event('quickReset338'))
  waitingMate = undefined
  revision++
  engine.stop()
  view = next
  live = undefined
  joined = undefined
  fail()
  show('extras', false)
  show('choices', false)
  show('invite', false)
  el('extras').replaceChildren()
  el('choices').replaceChildren()
  const lobby = next === 'lobby',
    puzzle = next === 'puzzle'
  show('clocks', lobby)
  show('matchBar', !lobby)
  show('reset', lobby || puzzle)
  show('hint', puzzle)
  show('stop', !lobby && !puzzle)
  for (const id of ['lobby', 'puzzle']) {
    const active = (id === 'puzzle') === puzzle
    btn(id).setAttribute('aria-selected', String(active))
    btn(id).tabIndex = active ? 0 : -1
    btn(id).disabled = id === 'puzzle' && (next === 'online' || next === 'queued')
  }
  el('activity').setAttribute('aria-labelledby', puzzle ? 'puzzle' : 'lobby')
  text('white', '')
  text('black', '')
  text('stop', 'Back')
  btn('stop').onclick = () => lobbyView()
  el('announcement').textContent = ''
}
function lobbyView() {
  if (busy()) {
    jump()
    return
  }
  resetUI('lobby')
  game = initial()
  board.set(game)
  say('Warm up · White to move')
  displayChallenges()
}
function puzzleView() {
  if (busy()) {
    jump()
    return
  }
  resetUI('puzzle')
  myDay = dayNumber()
  game = daily(myDay)
  side = game.turn()
  text('matchTitle', (side === 'w' ? 'White' : 'Black') + ' to move · Mate in one')
  board.set(game, true, side === 'b')
  say('Find checkmate in one move.')
  const twins = action('extras', 'One Piece Apart', () => void practice(twins))
  const tip = document.createElement('span')
  tip.textContent = 'Mate, escape, then mate again.'
  el('extras').append(tip)
}
function displayChallenges() {
  if (view !== 'lobby') return
  el('choices').replaceChildren()
  show('choices', false)
  document.querySelectorAll<HTMLButtonElement>('[data-time]').forEach((b) => {
    const key = b.dataset.time as Clock,
      open = (challenge[key] || 0) > 0
    b.classList.toggle('open', open)
    const label = b.querySelector('small')
    if (label) label.textContent = (open ? 'Join ' : '') + clocks[key].name
    b.title = (open ? 'Accept ' : 'Find ') + key + ' ' + clocks[key].name + ' challenge'
    if (open) action('choices', 'Join ' + key + ' ' + clocks[key].name, () => seek(key))
  })
}
function invite(reward: string) {
  if (!session.persistent) {
    fail('Storage is unavailable. Progress cannot follow you through sign-up in this browser.')
    return
  }
  try {
    if (sessionStorage.getItem('gm-access-restricted131') === '1') return
  } catch {}
  text('reward', reward)
  show('invite')
}
function localEnd() {
  lastPractice = game
  board.set(game, false, side === 'b')
  say(
    game.isCheckmate() ? (game.turn() === side ? 'Checkmate · You lost' : 'Checkmate · You won') : 'Draw'
  )
  show('extras', false)
  el('extras').replaceChildren()
  action('extras', 'Review game', () => openReview(false, game))
  action('extras', 'Play again', () => bot())
  invite('Game over.')
}
function thinking(ticket: number) {
  say('Stockfish 19 is thinking…')
  board.set(game, false, side === 'b')
  void engine
    .evaluate(game, 7)
    .then(({ move }) => {
      if (ticket !== revision) return
      play(game, move)
      if (game.isGameOver()) return localEnd()
      board.set(game, true, side === 'b')
      say((game.inCheck() ? 'Check · ' : '') + 'Your move')
    })
    .catch(() => {
      if (ticket !== revision) return
      say('The engine stopped.')
      action('extras', 'Retry', () => {
        el('extras').replaceChildren()
        thinking(ticket)
      })
    })
}
function bot(fen?: string) {
  if (busy()) {
    jump()
    return
  }
  resetUI('engine')
  game = new Chess(fen)
  side = game.turn()
  board.set(game, true, side === 'b')
  text('matchTitle', fen ? 'Comeback · Stockfish 19' : 'Practice · Stockfish 19')
  text('stop', 'End practice')
  say('You play ' + (side === 'w' ? 'White' : 'Black') + ' · Your move')
}
function move(uci: string) {
  if (view === 'online' && live && !live.result) {
    if (emit({ type: 'move', game: live.id, ply: live.moves.length, move: uci })) {
      board.set(game, false, side === 'b')
      say('Sending move…')
    }
    return
  }
  if (view === 'puzzle') {
    play(game, uci)
    if (!game.isCheckmate()) {
      game.undo()
      board.set(game, true, side === 'b')
      say('That isn’t mate. Try another move.')
      return
    }
    board.set(game, false, side === 'b')
    say('Checkmate! Puzzle solved.')
    show('hint', false)
    if (myDay !== dayNumber()) say('Solved! Reset for today’s puzzle.')
    else {
      const guest = session.sessionId
      if (guest) waitingMate = { guest, day: myDay, move: uci, sentOn: isOpen() ? epoch : -1 }
      if (!emit({ type: 'solve', day: myDay, move: uci }))
        fail(
          guest
            ? 'Solved offline. Keep this puzzle open to save when you reconnect.'
            : 'Solved offline. Reconnect and solve again to earn the medal.'
        )
    }
    return
  }
  if (view !== 'lobby' && view !== 'engine') return
  play(game, uci)
  if (view === 'engine') {
    if (game.isGameOver()) return localEnd()
    thinking(revision)
    return
  }
  board.set(game)
  say(
    game.isCheckmate()
      ? 'Checkmate · Reset to play again'
      : game.isDraw()
        ? 'Draw · Reset to play again'
        : (game.inCheck() ? 'Check' : 'Warm up') +
          ' · ' +
          (game.turn() === 'w' ? 'White' : 'Black') +
          ' to move'
  )
}
function seek(clock: Clock) {
  if (busy()) {
    jump()
    return
  }
  if (view !== 'lobby') lobbyView()
  pending = clock
  btn('start').disabled = true
  if (isOpen()) emit({ type: 'seek', clock })
  else {
    say('Connecting to Quick Play…')
    setTimeout(() => {
      if (pending && !isOpen()) {
        pending = undefined
        btn('start').disabled = false
        say('Lobby unavailable.')
        action('extras', 'Play Stockfish 19', () => bot())
      }
    }, 3500)
  }
  jump()
}
function queued(clock: Clock, since: number) {
  resetUI('queued')
  joined = clock
  started = since
  afterCancel = false
  game = new Chess()
  board.set(game, false)
  text('matchTitle', 'Finding a player · ' + clock + ' ' + clocks[clock].name)
  say('Your challenge is open.')
  text('stop', 'Cancel')
  btn('stop').onclick = () => {
    afterCancel = false
    emit({ type: 'cancel' })
  }
}
function tick() {
  if (view === 'queued' && joined && Date.now() - started >= 12000 && !el('extras').childElementCount) {
    say('Still waiting for a player.')
    action('extras', 'Play Stockfish 19 instead', () => {
      afterCancel = true
      emit({ type: 'cancel' })
    })
  }
  if (view !== 'online' || !live) return
  const now = remaining(live, Date.now() + offset)
  for (const c of ['w', 'b'] as const) {
    const sec = Math.ceil(now[c] / 1000)
    text(
      c === 'w' ? 'white' : 'black',
      (c === side ? 'You ' : 'Rival ') + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
    )
  }
}
function liveGame(g: Game, seat: Side, now: number) {
  const fresh = view !== 'online' || live?.id !== g.id
  const changed = fresh || g.moves.length !== live?.moves.length || g.result
  if (fresh) {
    reviewDialog.close()
    el<HTMLDialogElement>('tips').close()
    resetUI('online')
    text('stop', 'Resign')
    btn('stop').onclick = () => {
      const confirm = el<HTMLDialogElement>('confirm')
      confirm.returnValue = 'cancel'
      confirm.onclose = () => {
        if (confirm.returnValue === 'resign' && view === 'online' && live?.id === g.id)
          emit({ type: 'resign', game: g.id })
      }
      confirm.showModal()
    }
  }
  side = seat
  live = g
  offset = now - Date.now()
  afterCancel = false
  if (changed || !board.allowed) {
    game = replay(g.moves)
    board.set(game, seat === game.turn() && !g.result, seat === 'b')
  }
  text('matchTitle', g.clock + ' · ' + (seat === 'w' ? 'White' : 'Black'))
  tick()
  if (g.result) {
    el<HTMLDialogElement>('confirm').close('cancel')
    view = 'done'
    // Resignations and flag falls cannot be inferred from the last position.
    game.header('Result', g.result === 'draw' ? '1/2-1/2' : g.result === 'w' ? '1-0' : '0-1')
    btn('puzzle').disabled = false
    say(resultText(g.result, seat) + ' · ' + g.reason)
    text('stop', 'Lobby')
    btn('stop').onclick = lobbyView
    action('extras', 'Play again', () => seek(g.clock))
    if (g.moves.length) action('extras', 'Review', () => openReview(false, game))
    if (g.result !== seat && g.result !== 'draw' && g.moves.length >= 2)
      action('extras', 'Comeback', () => openReview(true, game))
    invite('Save this match.')
  } else
    say(
      (game.inCheck() ? 'Check · ' : '') +
        (game.turn() === seat ? 'Your move' : 'Waiting for your opponent')
    )
  if (fresh) jump()
}
function receive(m: Feed) {
  switch (m.type) {
    case 'lobby': {
      const n = Object.values(m.openings).reduce((a, b) => a + b, 0)
      text('presence', m.online + ' online · ' + n + ' open challenge' + (n === 1 ? '' : 's'))
      el('status').classList.add('online')
      if (JSON.stringify(challenge) !== JSON.stringify(m.openings)) {
        challenge = m.openings
        displayChallenges()
      }
      break
    }
    case 'queued':
    case 'game':
      btn('start').disabled = false
      pending = undefined
      if (m.type === 'queued') queued(m.clock, m.since)
      else liveGame(m.game, m.side, m.now)
      break
    case 'error':
      pending = undefined
      btn('start').disabled = false
      fail(m.message)
      break
    case 'progress':
      session.record(m.progress)
      if (view === 'done' && live && m.progress.history[0]?.id === live.id) {
        const latest = m.progress.history[0]
        text(
          'reward',
          'Casual rating ' +
            m.progress.ratings[latest.clock] +
            ' (' +
            (latest.change > 0 ? '+' : '') +
            latest.change +
            ')'
        )
      }
      break
    case 'idle':
      if (view === 'puzzle' && waitingMate && waitingMate.sentOn !== epoch) {
        const solution = waitingMate
        if (solution.day === dayNumber() && solution.guest === session.sessionId) {
          solution.sentOn = epoch
          emit({ type: 'solve', day: solution.day, move: solution.move })
        } else {
          waitingMate = undefined
          fail('The day or guest session changed. Reset to play today’s puzzle.')
        }
      }
      if (view === 'queued' || view === 'online') {
        const abandoned = view === 'online'
        view = 'done'
        if (afterCancel) {
          afterCancel = false
          bot()
        } else lobbyView()
        if (abandoned) say('Game ended. Open Review to see recent games.')
      }
      break
    case 'solved':
      if (view === 'puzzle' && game.isCheckmate()) {
        waitingMate = undefined
        fail()
        invite('Daily mate medal earned.')
      }
      break
  }
}
async function connect() {
  const serial = ++epoch
  function later() {
    if (serial !== epoch || !host.isConnected) return
    el('status').classList.remove('online')
    text('presence', 'Lobby reconnecting…')
    challenge = {}
    displayChallenges()
    if (view === 'online' || view === 'queued') {
      board.set(game, false, side === 'b')
      say('Reconnecting to your game…')
    }
    if (pending && attempts >= 1) {
      pending = undefined
      btn('start').disabled = false
      say('Lobby unavailable.')
      action('extras', 'Play Stockfish 19', () => bot())
    }
    const delay = Math.min(15000, 750 * 2 ** Math.min(5, attempts++))
    setTimeout(() => {
      if (serial === epoch && !offline) void connect()
    }, delay)
  }
  try {
    const guest = await session.open()
    if (serial !== epoch || offline || !host.isConnected) return
    if (hosted()) {
      wire = playLink(
        guest,
        (m) => {
          if (serial === epoch && host.isConnected) receive(m)
        },
        () => {
          if (serial !== epoch) return
          attempts = 0
          if (pending) emit({ type: 'seek', clock: pending })
        },
        later,
        view === 'online' ? live?.id : undefined
      )
      return
    }
    const ws = new WebSocket(
      (location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/quick/live'
    )
    wire = ws
    ws.onopen = () => {
      attempts = 0
      if (pending) emit({ type: 'seek', clock: pending })
    }
    ws.onmessage = (e) => {
      if (serial === epoch && host.isConnected) receive(JSON.parse(e.data))
    }
    ws.onclose = (e) => {
      if (serial !== epoch) return
      if (e.code === 4001 || e.code === 4002) {
        btn('start').disabled = false
        pending = undefined
        text('presence', 'Reload for a new guest session')
        el('status').classList.remove('online')
        return
      }
      later()
    }
  } catch {
    later()
  }
}
window.addEventListener('pagehide', () => {
  offline = true
  epoch++
  wire?.close()
  engine.stop()
})
window.addEventListener('pageshow', (e) => {
  if (e.persisted) {
    offline = false
    void connect()
  }
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return
  if (isOpen() && busy()) emit({ type: 'sync' })
  if (!isOpen() && wire?.readyState !== WebSocket.CONNECTING) void connect()
})
const notation = el<HTMLTextAreaElement>('notation')
const sample = '1. e4 e5 2. Nf3 Nc6 3. Bc4 d6 4. Nc3 Bg4 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0'
let comeback = false
function openReview(retry = false, source?: Chess) {
  if (busy()) {
    jump()
    say('Finish or cancel your match before reviewing.')
    return
  }
  comeback = retry
  text('reviewTitle', retry ? 'Comeback Challenge' : 'Review a Game')
  text('analyze', retry ? 'Find a position to replay' : 'Analyze game')
  text('validation', '')
  notation.value = source?.pgn() || ''
  el('recent').replaceChildren()
  const entries = (session.progress ?? session.cached())?.history ?? []
  for (const m of entries
    .filter((m) => m.moves.length && (!retry || (m.result !== m.side && m.result !== 'draw')))
    .slice(0, 4)) {
    action(
      'recent',
      resultText(m.result, m.side) + ' · ' + m.clock + ' · ' + new Date(m.ended).toLocaleString(),
      () => {
        const past = replay(m.moves)
        past.header('Result', m.result === 'draw' ? '1/2-1/2' : m.result === 'w' ? '1-0' : '0-1')
        notation.value = past.pgn()
      }
    )
  }
  if (lastPractice)
    action('recent', 'Last practice game', () => {
      notation.value = lastPractice!.pgn()
    })
  el('switchback338')?.remove()
  if (!retry) {
    const row = document.createElement('div')
    row.id = 'switchback338'
    const text = document.createElement('p')
    text.textContent =
      'Want to try before seeing the answer? Find the reply, then rewind and improve the move.'
    row.append(text)
    reviewDialog.append(row)
    action(row.id, 'Try Switchback', () => void startReview(true))
  }
  reviewDialog.showModal()
}
async function startReview(blind = false) {
  if (busy()) return
  const source = new Chess()
  try {
    if (notation.value.length > 65536) throw Error()
    source.loadPgn(notation.value.trim())
    if (!source.history().length || source.history().length > 600) throw Error()
  } catch {
    text('validation', 'Enter a legal PGN with 1–600 moves.')
    return
  }
  const result = source.getHeaders().Result
  const loser = source.isCheckmate()
    ? source.turn()
    : result === '1-0'
      ? 'b'
      : result === '0-1'
        ? 'w'
        : undefined
  if (comeback && !loser) {
    text('validation', 'Choose a loss ending in checkmate, 1-0 or 0-1.')
    return
  }
  reviewDialog.close()
  resetUI('review')
  jump()
  text('matchTitle', 'Stockfish 19 · Quick review')
  board.set(source, false)
  say('Starting Stockfish 19…')
  const id = revision
  try {
    const point = await review(
      source,
      engine,
      (n, total) => say('Reviewing move ' + n + ' of ' + total + '…'),
      comeback ? loser : undefined
    )
    if (id !== revision) return
    if (comeback) return bot(point.fen)
    const before = new Chess(point.fen)
    board.set(before, false, before.turn() === 'b')
    text(
      'matchTitle',
      point.loss ? 'Turning point · Ply ' + point.ply : 'No clear swing · Ply ' + point.ply
    )
    const reveal = () => say('Played ' + point.actual + ' · Stockfish 19 suggests ' + point.better)
    if (point.moments.length) {
      const start = action('extras', 'Switchback', () => void practice(start, point.moments))
      if (blind) {
        say('The line is hidden. Play Switchback or show the move.')
        void practice(start, point.moments)
      } else reveal()
    } else if (blind) say('No clear mistake with a reply. Try another game or show this move.')
    else reveal()
    action('extras', 'Show move', () => {
      reveal()
      const line = new Chess(point.fen)
      play(line, point.choice)
      board.set(line, false, before.turn() === 'b')
    })
    action('extras', 'Replay this position', () => bot(point.fen))
  } catch {
    if (id === revision) {
      say('Couldn’t finish this review.')
      action('extras', 'Retry', () => void startReview(blind))
    }
  }
}
function nav(open: boolean) {
  el('mainNav').classList.toggle('shown', open)
  btn('openNav').setAttribute('aria-expanded', String(open))
  if (!open) el<HTMLDetailsElement>('learn').open = false
}
btn('openNav').onclick = () => nav(!el('mainNav').classList.contains('shown'))
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.querySelector('header')?.contains(document.activeElement)) {
    if (el('mainNav').classList.contains('shown') && btn('openNav').getClientRects().length) {
      nav(false)
      btn('openNav').focus()
    } else if (el<HTMLDetailsElement>('learn').open) {
      el<HTMLDetailsElement>('learn').open = false
      el('learn').querySelector('summary')!.focus()
    }
  }
})
document.addEventListener('click', (e) => {
  if (!(e.target as Element).closest('header')) nav(false)
})
document.querySelectorAll<HTMLAnchorElement>('a[href^="/?"]').forEach(
  (a) =>
    (a.onclick = (event) => {
      if (busy()) {
        event.preventDefault()
        jump()
        fail('Finish your game or cancel your search before switching accounts.')
        return
      }
      if (a.search === '?join=1') session.prepareSignup()
    })
)
document.querySelectorAll<HTMLButtonElement>('[data-review]').forEach(
  (b) =>
    (b.onclick = () => {
      nav(false)
      openReview()
    })
)
document
  .querySelectorAll<HTMLButtonElement>('[data-time]')
  .forEach((b) => (b.onclick = () => seek(b.dataset.time as Clock)))
document
  .querySelectorAll<HTMLButtonElement>('[data-live],#start')
  .forEach((b) => (b.onclick = () => seek('10+0')))
document.querySelector<HTMLButtonElement>('[data-comeback]')!.onclick = () => openReview(true)
document.querySelectorAll<HTMLAnchorElement>('[data-tab]').forEach(
  (a) =>
    (a.onclick = (e) => {
      e.preventDefault()
      nav(false)
      if (a.dataset.tab === 'puzzle') puzzleView()
      else lobbyView()
      jump()
    })
)
for (const name of ['lobby', 'puzzle']) {
  const tab = btn(name)
  tab.onclick = () => {
    if (!busy() && view !== name) {
      ;(name === 'lobby' ? lobbyView : puzzleView)()
      if (host.getBoundingClientRect().bottom > innerHeight) host.scrollIntoView({ block: 'nearest' })
    }
  }
  tab.onkeydown = (e) => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault()
      const next = btn(
        e.key === 'Home' ? 'lobby' : e.key === 'End' ? 'puzzle' : name === 'lobby' ? 'puzzle' : 'lobby'
      )
      if (!next.disabled) {
        next.focus()
        next.click()
      }
    }
  }
}
btn('left').onclick = () => {
  el('board').parentElement!.scrollLeft = 0
}
btn('right').onclick = () => {
  el('board').parentElement!.scrollLeft = 400
}
btn('reset').onclick = () => (view === 'puzzle' ? puzzleView() : lobbyView())
btn('hint').onclick = () => {
  const m = game.moves({ verbose: true }).find((m) => m.san.endsWith('#'))
  if (m) say('Try the piece on ' + m.from + '.')
}
btn('dismiss').onclick = () => show('invite', false)
btn('help').onclick = () => el<HTMLDialogElement>('tips').showModal()
btn('closeReview').onclick = () => reviewDialog.close()
btn('sample').onclick = () => {
  notation.value = sample
  text('validation', '')
}
btn('analyze').onclick = () => void startReview()
if (!(window as Window & { quickLeaving?: boolean }).quickLeaving) {
  const quick = new URLSearchParams(location.search).get('quick')
  if (location.hash === '#puzzle' || quick === 'twins') {
    puzzleView()
    if (quick === 'twins') el('extras').querySelector('button')?.click()
  } else {
    lobbyView()
    if (quick === 'review') openReview()
  }
  setInterval(tick, 250)
  void connect()
}
