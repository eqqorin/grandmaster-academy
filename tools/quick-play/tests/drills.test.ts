import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { judge, pairCount, twin, switchback } from '../src/drills/rounds.ts'
import { Engine, review } from '../src/engine.ts'

test('Eight original pairs each change one piece, preserve legal kings and have a unique escape and two distinct mates', () => {
  assert.equal(pairCount, 8)
  const seen = new Set<string>()
  for (let i = 0; i < pairCount; i++) {
    const { steps } = twin(Chess, i)
    const [a, escape, b] = steps
    for (const step of steps) {
      const start = step.board.fen()
      assert.ok(!seen.has(start))
      seen.add(start)
      const attacker = step.board.turn()
      const otherKing = step.board.findPiece({ color: attacker === 'w' ? 'b' : 'w', type: 'k' })[0]
      assert.equal(step.board.isAttacked(otherKing, attacker), false)
      const allowed = step.board
        .moves({ verbose: true })
        .filter((m) => !step.mate || m.san.endsWith('#'))
      assert.deepEqual(
        allowed.map((m) => m.lan),
        [step.answer.lan]
      )
      const result = judge(step, step.answer.lan, Chess)
      assert.ok(result.pass)
      assert.equal(result.next.isCheckmate(), !!step.mate)
      assert.equal(step.board.fen(), start)
    }
    const changed = a.board
      .board()
      .flat()
      .map((p, k) => [p, b.board.board().flat()[k]])
      .filter(([x, y]) => x?.type !== y?.type || x?.color !== y?.color)
    assert.equal(changed.length, 2)
    const old = changed.flatMap(([x]) => (x ? [x.color + x.type] : []))
    assert.equal(old.length, 1)
    assert.deepEqual(
      changed.flatMap(([, y]) => (y ? [y.color + y.type] : [])),
      old
    )
    assert.notEqual(a.answer.lan, b.answer.lan)
    const trap = judge(b, a.answer.lan, Chess)
    assert.equal(trap.pass, false)
    assert.equal(trap.next.fen(), escape.board.fen())
    assert.ok(trap.note.includes(escape.answer.san))
  }
})

const position = {
  fen: 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2',
  played: 'g2g4',
  bestU: 'e2e4',
  refutation: 'd8h4',
}

test('Switchback rewinds the same game, compares legal replies, and rejects missing or invalid lines', () => {
  const [reply, repair] = switchback(Chess, position).steps
  assert.equal(reply.board.turn(), 'b')
  assert.equal(reply.answer.san, 'Qh4#')
  assert.equal(repair.board.fen(), position.fen)
  assert.equal(judge(repair, 'g2g4', Chess).pass, false)
  assert.equal(judge(repair, 'e2e4', Chess).pass, true)
  assert.equal(repair.board.fen(), position.fen)
  for (const patch of [
    { refutation: '' },
    { refutation: 'd8d1' },
    { bestU: 'g2g4' },
    { played: 'h2h6' },
  ]) {
    assert.throws(() => switchback(Chess, { ...position, ...patch }))
  }
})
test('Quick review uses the already searched reply even when the actual opponent missed it', async () => {
  const source = new Chess(position.fen)
  source.move('g4')
  source.move('Nc6')
  const calls: string[] = []
  const engine = new Engine()
  engine.evaluate = async (game) => {
    const i = calls.push(game.fen()) - 1
    return { move: ['e2e4', 'd8h4', 'e2e4'][i], score: [0, 99999, 0][i], depth: 8 }
  }
  const before = source.fen()
  const report = await review(source, engine, () => {}, 'w')
  assert.deepEqual(report.moments, [{ ...position, loss: 99999 }])
  assert.equal(calls.length, 3)
  assert.equal(source.fen(), before)
  engine.evaluate = async (game) => ({ move: game.moves({ verbose: true })[0].lan, score: 0, depth: 8 })
  assert.deepEqual((await review(source, engine, () => {})).moments, [])
})
test('The recorded promotion piece matters and any alternate immediate mate is accepted', () => {
  const round = switchback(Chess, {
    fen: '8/2P4k/8/8/8/8/7K/8 w - - 0 1',
    played: 'h2h3',
    bestU: 'c7c8q',
    refutation: 'h7g7',
  })
  assert.equal(judge(round.steps[1], 'c7c8n', Chess).pass, false)
  assert.equal(judge(round.steps[1], 'c7c8q', Chess).pass, true)
  const board = new Chess('7k/5K2/6Q1/8/8/8/8/8 w - - 0 1')
  const wins = board.moves({ verbose: true }).filter((m) => m.san.endsWith('#'))
  assert.ok(wins.length > 1)
  assert.ok(judge({ board, title: '', prompt: '', answer: wins[0] }, wins[1].lan, Chess).pass)
})
