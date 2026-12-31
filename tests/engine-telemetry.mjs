import test from 'node:test';
import assert from 'node:assert/strict';
import { collect, disagreement, quietPosition } from '../src/engine/telemetry.js';
import { Chess, DEFAULT_POSITION } from '../assets/chess.mjs';

const game = new Chess();
game.move('e4');
const fen = game.fen();
const gma = { engineId: 'gma-engine-v1.0-nnue', bestMove: 'e7e5', depth: 4, scoreCp: -60 };
const reference = { engineId: 'Stockfish 19 Lite', bestMove: 'c7c5', depth: 15, scoreCp: 60 };
const pair = { fen, gma, reference, gameResult: '1-0' };

test('exact boundary, side-to-move conversion and allowlist', () => {
  assert.deepEqual(disagreement({...pair, email:'ignored', pgn:'ignored', gameId:123}),
    { p_fen: fen, p_gma:60, p_reference:-60, p_depth:4, p_reference_depth:15,
      p_source:reference.engineId, p_move:'c7c5', p_result:'1-0', p_version:gma.engineId });
  for (const override of [{scoreCp:59}, {scoreCp:null}, {mateIn:0}, {depth:14},
      {engineId:'unknown'}, {bestMove:'e2e4'}]) {
    assert.equal(disagreement({...pair, reference:{...reference,...override}}), undefined);
  }
  assert.equal(disagreement({...pair,gameResult:'Jane'}), undefined);
  assert.equal(disagreement({...pair,fen:fen+' Jane'}), undefined);
});

test('rejects check, capture, promotion, en passant, terminal positions', () => {
  assert(quietPosition(DEFAULT_POSITION));
  for (const pos of ['7k/8/8/8/8/8/4r3/4K3 w - - 0 1',
    '7k/8/8/8/3p4/4P3/8/4K3 w - - 0 1','7k/P7/8/8/8/8/8/4K3 w - - 0 1',
    '7k/8/8/3pP3/8/8/8/4K3 w - d6 0 1','7k/6Q1/6K1/8/8/8/8/8 b - - 0 1'])
    assert.equal(quietPosition(pos), undefined);
});

test('postgame searches compare completed depths once per normalized root', async () => {
  const calls = [];
  const adapter = {analyzePosition: async (_, {depth}) => depth === 4 ? gma :
    {...reference, engineId:gma.engineId, depth:7}};
  await collect([{fen},{fen:fen.replace(/0 1$/, '4 10')}], '0-1', adapter,
    (...args) => calls.push(args), () => true);
  assert.equal(calls.length,1);
  assert.equal(calls[0][1].p_source, 'gma-deep');
  assert.equal(disagreement({...pair,reference:{...reference,engineId:gma.engineId,depth:5}}),undefined);
  await collect([{fen}], '0-1', adapter, assert.fail, () => false);
});

test('ACPL uses bot moves only, reverses the child score and skips mates', async () => {
  const {botLoss} = await import('../src/engine/telemetry.js');
  const engine = {analyzePosition: async (fen,{depth}) => ({
    bestMove:'a2a3',depth,scoreCp:({a:120,b:-50,c:null,d:300})[fen]
  })};
  const history = [{color:'b',before:'a',after:'b',lan:'a2a4'},
    {color:'w',before:'a',after:'b'}, {color:'b',before:'c',after:'b'},
    {color:'b',before:'d',lan:'a2a3'}];
  assert.deepEqual(await botLoss(history,'b',engine,()=>true),{p_loss:70,p_moves:2});
});
