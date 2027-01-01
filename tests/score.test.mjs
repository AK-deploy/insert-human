import test from 'node:test';
import assert from 'node:assert/strict';
import { score, wilson, bits, PARAMS } from '../validator/score.mjs';

// Small worlds built by hand, so every case runs in a millisecond.
const G = (id, maker, filedBlock, extra = {}) => ({ hash: 'g-' + id, id, name: id, say: '', born: '', maker, filedBlock, filedEpoch: 0, ok: true, ...extra });
const M = (id, owner, filedBlock) => ({ hash: 'm-' + id, id, owner, filedBlock, ok: true });
const plays = (game, passes, fails, sessions = 40) => {
  const out = [];
  for (let i = 0; i < passes + fails; i++) out.push({ game: 'g-' + game, seed: game + i, session: 's' + (i % sessions), pass: i < passes, ticks: 120, at: i });
  return out;
};
const world = ({ games, machines, res, people, blind = 12 }) => {
  const input = { epoch: 1, games, machines, blind: {}, results: {}, plays: people };
  for (const g of games) { input.blind[g.hash] = { k: blind, n: 100 }; input.results[g.hash] = {}; for (const m of machines) { const k = (res[g.id] || {})[m.id] ?? 10; input.results[g.hash][m.hash] = { k, n: 100, sig: m.id + ':' + g.id + ':' + k + (res.sig?.[m.id] ?? '') }; } }
  return input;
};
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test('nobody has played: nothing is paid, everything burns', () => {
  const r = score(world({ games: [G('a', 'K1', 200)], machines: [M('x', 'P1', 100)], res: {}, people: [] }));
  assert.deepEqual(r.weights, {}); assert.equal(r.burn, 1); assert.equal(r.games[0].state, 'waiting for people');
});

test('people pass, the machine does not: the maker is paid, and only the gap is paid', () => {
  const r = score(world({ games: [G('a', 'K1', 200)], machines: [M('x', 'P1', 100)], res: { a: { x: 10 } }, people: plays('a', 36, 4) }));
  assert.equal(r.games[0].state, 'standing');
  assert.ok(r.weights.K1 > 0.25 && r.weights.K1 < 0.5);            // half the emission is the maker pot, and it pays the gap, not all of it
  assert.ok(Math.abs(r.weights.K1 - 0.5 * r.games[0].gap) < 1e-9);
  assert.ok(!r.weights.P1);                                          // the machine was no better than a blind tapper
  assert.ok(Math.abs(sum(r.weights) + r.burn - 1) < 1e-9);
});

test('a machine filed BEFORE a game passes it: the machine is paid and the game falls', () => {
  const r = score(world({ games: [G('a', 'K1', 200)], machines: [M('x', 'P1', 100)], res: { a: { x: 90 } }, people: plays('a', 36, 4) }));
  assert.equal(r.games[0].state, 'fallen'); assert.ok(!r.weights.K1); assert.ok(r.weights.P1 > 0.3);
});

test('a machine filed AFTER a game passes it: the game falls, and the machine gets nothing for a test it had seen', () => {
  const r = score(world({ games: [G('a', 'K1', 200)], machines: [M('x', 'P1', 300)], res: { a: { x: 95 } }, people: plays('a', 36, 4) }));
  assert.equal(r.games[0].state, 'fallen'); assert.deepEqual(r.weights, {}); assert.equal(r.burn, 1);
});

test('a game only its maker can pass (a secret key): people fail it, so it earns nothing', () => {
  const r = score(world({ games: [G('a', 'K1', 200)], machines: [M('x', 'P1', 100)], res: { a: { x: 0 } }, people: plays('a', 3, 37), blind: 0 }));
  assert.equal(r.games[0].state, 'too hard for people'); assert.ok(!r.weights.K1);
});

test('a copied machine (same taps on every round) earns nothing; the first filing keeps the pay', () => {
  const games = [G('a', 'K1', 200)], res = { a: { x: 90, y: 90 }, sig: { x: '', y: '' } };
  const w = world({ games, machines: [M('x', 'P1', 100), M('y', 'P2', 150)], res, people: plays('a', 36, 4) });
  w.results['g-a']['m-y'].sig = w.results['g-a']['m-x'].sig;       // identical behaviour
  const r = score(w);
  assert.ok(r.weights.P1 > 0.3); assert.ok(!r.weights.P2); assert.equal(r.machines.find((m) => m.id === 'y').state, 'copy');
});

test('ten reskins of one game pay like three', () => {
  const ten = Array.from({ length: 10 }, (_, i) => G('a' + i, 'K1', 200 + i)), one = [G('b', 'K2', 200)];
  const people = [...ten.flatMap((g) => plays(g.id, 36, 4)), ...plays('b', 36, 4)];
  const r = score(world({ games: [...ten, ...one], machines: [M('x', 'P1', 100)], res: {}, people }));
  assert.ok(Math.abs(r.weights.K1 / r.weights.K2 - 3) < 1e-6);
});

test('one browser session cannot stuff the ballot: only a few of its plays count', () => {
  const r = score(world({ games: [G('a', 'K1', 200)], machines: [M('x', 'P1', 100)], res: {}, people: plays('a', 200, 0, 1) }));
  assert.equal(r.games[0].people.n, PARAMS.perSession); assert.equal(r.games[0].state, 'waiting for people');
});

test('the same round sent twice counts once', () => {
  const p = plays('a', 20, 0); const twice = [...p, ...p];
  const r = score(world({ games: [G('a', 'K1', 200)], machines: [M('x', 'P1', 100)], res: {}, people: twice }));
  assert.equal(r.games[0].people.n, 20);
});

test('a machine fed answers by one maker gains little: each maker is one voice', () => {
  const games = [G('a', 'K1', 200), G('b', 'K2', 200), G('c', 'K3', 200), G('d', 'K4', 200)];
  const people = games.flatMap((g) => plays(g.id, 36, 4));
  const fed = score(world({ games, machines: [M('x', 'P1', 100)], res: { a: { x: 100 } }, people }));       // perfect on K1's game only
  const real = score(world({ games, machines: [M('x', 'P1', 100)], res: { a: { x: 70 }, b: { x: 70 }, c: { x: 70 }, d: { x: 70 } }, people }));
  assert.ok(fed.machines[0].score < 0.26); assert.ok(real.machines[0].score > 0.5);
});

test('a game a blind tapper passes too often is refused', () => {
  const r = score(world({ games: [G('a', 'K1', 200)], machines: [], res: {}, people: plays('a', 40, 0), blind: 50 }));
  assert.equal(r.games[0].state, 'refused');
});

test('bounds lean the safe way: few plays give a low human rate, few rounds a high machine rate', () => {
  assert.ok(wilson(6, 6, PARAMS.z, false) < 0.7); assert.ok(wilson(90, 100, PARAMS.z, false) > 0.83);
  assert.ok(wilson(10, 100, PARAMS.z, true) > 0.15); assert.ok(bits(0.9, 0.1) > 2.5); assert.ok(bits(0.5, 0.5) < 1e-9);
});

test('filing somebody else\'s game file earns nothing and takes nothing from its maker', () => {
  const people = plays('a', 36, 4);
  const alone = score(world({ games: [G('a', 'K1', 200)], machines: [M('x', 'P1', 100)], res: {}, people }));
  const thief = { ...G('a', 'K2', 300), copyOf: 'K1' };              // the same file, filed later by K2
  const both = score(world({ games: [G('a', 'K1', 200), thief], machines: [M('x', 'P1', 100)], res: {}, people }));
  assert.equal(both.weights.K1, alone.weights.K1); assert.ok(!both.weights.K2);
  assert.equal(both.games.find((g) => g.maker === 'K2').state, 'copy');
});
