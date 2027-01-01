import test from 'node:test';
import assert from 'node:assert/strict';
import { score, wilson, bits, PARAMS } from '../validator/score.mjs';

// Small worlds built by hand, so every case runs in a millisecond.
const G = (id, maker, filedBlock, extra = {}) => ({ hash: 'g-' + id, id, name: id, say: '', born: '', maker, filedBlock, filedEpoch: 0, ok: true, ...extra });
const M = (id, owner, filedBlock) => ({ hash: 'm-' + id, id, owner, filedBlock, ok: true });
// plays from invited people: forty seats unless said otherwise. open = true makes them plays from the open arcade.
const plays = (game, passes, fails, seats = 40, open = false) => {
  const out = [];
  for (let i = 0; i < passes + fails; i++) out.push({ game: 'g-' + game, seed: game + i, session: 'b' + (i % seats), seat: open ? undefined : 's' + (i % seats), pass: i < passes, ticks: 120, at: i });
  return out;
};
// res[game][machine] = how many of the 100 rounds the machine passes (10 if not said). They are the first
// rounds, unless rounds[game][machine] says where they start, or gives the whole row as a string of 0s and 1s.
const world = ({ games, machines, res, people, blind = 12, rounds = {} }) => {
  const input = { epoch: 1, games, machines, blind: {}, results: {}, plays: people };
  for (const g of games) {
    input.blind[g.hash] = { k: blind, n: 100 }; input.results[g.hash] = {};
    for (const m of machines) {
      const at = (rounds[g.id] || {})[m.id] ?? 0;
      const k = typeof at === 'string' ? [...at].filter((c) => c === '1').length : (res[g.id] || {})[m.id] ?? 10;
      const passed = typeof at === 'string' ? at : Array.from({ length: 100 }, (_, i) => (i >= at && i < at + k ? '1' : '0')).join('');
      input.results[g.hash][m.hash] = { k, n: 100, passed, sig: m.id + ':' + g.id + ':' + k + (res.sig?.[m.id] ?? '') };
    }
  }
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

test('filing somebody else\'s machine file earns nothing and takes nothing from its owner', () => {
  const games = [G('a', 'K1', 200)], people = plays('a', 36, 4), res = { a: { x: 90 } };
  const alone = score(world({ games, machines: [M('x', 'P1', 100)], res, people }));
  const thief = { ...M('x', 'P2', 100), copyOf: 'P1' };            // the same file (the same hash), first filed by P1
  const both = score(world({ games, machines: [M('x', 'P1', 100), thief], res, people }));
  assert.equal(both.weights.P1, alone.weights.P1); assert.ok(!both.weights.P2);
  assert.equal(both.machines.find((m) => m.owner === 'P2').state, 'copy');
});

test('a copy with its taps nudged passes the same rounds: it earns nothing, and takes nothing', () => {
  const games = [G('a', 'K1', 200)], people = plays('a', 36, 4), res = { a: { x: 90, y: 90 } };
  const alone = score(world({ games, machines: [M('x', 'P1', 100)], res, people }));
  const r = score(world({ games, machines: [M('x', 'P1', 100), M('y', 'P2', 150)], res, people }));   // different taps (another sig), same rounds won
  assert.equal(r.machines.find((m) => m.id === 'y').state, 'live');                                    // not caught as an exact copy
  assert.ok(!r.weights.P2); assert.equal(r.weights.P1, alone.weights.P1);
});

test('a later machine is paid for the rounds it adds; the earlier one keeps its own', () => {
  const games = [G('a', 'K1', 200)], people = plays('a', 36, 4), res = { a: { x: 50, y: 90 } };         // y passes x's fifty rounds and forty more
  const alone = score(world({ games, machines: [M('x', 'P1', 100)], res, people }));
  const r = score(world({ games, machines: [M('x', 'P1', 100), M('y', 'P2', 150)], res, people }));
  const luck = wilson(12, 100, PARAMS.z, true), added = ((wilson(40, 50, PARAMS.z, false) - luck) / (1 - luck)) * 0.5;
  assert.equal(r.weights.P1, alone.weights.P1);
  assert.ok(Math.abs(r.weights.P2 - PARAMS.machinePot * added) < 1e-9); assert.ok(r.weights.P2 > 0.1);
  const late = score(world({ games, machines: [M('x', 'P1', 150), M('y', 'P2', 100)], res, people }));  // the other way round: x adds nothing to y
  assert.ok(!late.weights.P1); assert.ok(late.weights.P2 > 0.3);
});

test('two machines filed in the same block: neither was first, so each is paid only for what the other does not pass', () => {
  const games = [G('a', 'K1', 200)], people = plays('a', 36, 4);
  const r = score(world({ games, machines: [M('x', 'P1', 100), M('y', 'P2', 100)], res: { a: { x: 60, y: 60 } }, rounds: { a: { y: 30 } }, people }));
  assert.ok(r.weights.P1 > 0.05); assert.ok(Math.abs(r.weights.P1 - r.weights.P2) < 1e-9);             // thirty rounds each, of the forty the other left open
  const race = score(world({ games, machines: [M('x', 'P1', 100), M('y', 'P2', 100)], res: { a: { x: 90, y: 90 } }, people }));
  assert.deepEqual(Object.keys(race.weights), []);                                                       // a copy that lands in the same block gains nothing
});

test('luck on the rounds that are left earns nothing', () => {
  const games = [G('a', 'K1', 200)], people = plays('a', 36, 4);
  const r = score(world({ games, machines: [M('x', 'P1', 100), M('y', 'P2', 150)], res: { a: { x: 50, y: 13 } }, rounds: { a: { y: 50 } }, people, blind: 26 }));
  assert.ok(r.weights.P1 > 0); assert.ok(!r.weights.P2);                                                 // 13 of the 50 open rounds is what a blind tapper gets
});

test('machines no better than luck close no rounds to the ones that come after', () => {
  const games = [G('a', 'K1', 500)], people = plays('a', 36, 4);
  let seed = 3; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const junk = Array.from({ length: 12 }, (_, i) => M('j' + i, 'J' + i, 100 + i)), good = M('x', 'P1', 300);
  const rounds = { a: {} }; for (const m of junk) rounds.a[m.id] = Array.from({ length: 100 }, () => (rnd() < 0.12 ? '1' : '0')).join('');
  const alone = score(world({ games, machines: [good], res: { a: { x: 90 } }, people }));
  const r = score(world({ games, machines: [...junk, good], res: { a: { x: 90 } }, rounds, people }));       // twelve blind tappers filed first
  assert.equal(r.weights.P1, alone.weights.P1); assert.equal(Object.keys(r.weights).filter((k) => k[0] === 'J').length, 0);
});

test('all the machines together are never paid more than the machine pot, whatever they pass', () => {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let t = 0; t < 200; t++) {
    const games = Array.from({ length: 1 + Math.floor(rnd() * 6) }, (_, i) => G('g' + i, 'K' + Math.floor(rnd() * 3), 100 + Math.floor(rnd() * 400)));
    const machines = Array.from({ length: 1 + Math.floor(rnd() * 6) }, (_, i) => M('m' + i, 'P' + i, 50 + Math.floor(rnd() * 400)));
    const rounds = {}; for (const g of games) { rounds[g.id] = {}; const p = rnd(); for (const m of machines) rounds[g.id][m.id] = Array.from({ length: 100 }, () => (rnd() < p ? '1' : '0')).join(''); }
    const r = score(world({ games, machines, res: {}, rounds, people: games.flatMap((g) => plays(g.id, 36, 4)), blind: Math.floor(rnd() * 30) }));
    const toMachines = machines.reduce((a, m) => a + (r.weights[m.owner] || 0), 0);
    assert.ok(toMachines <= PARAMS.machinePot + 1e-9, 'machines were paid ' + toMachines);
    assert.ok(Math.abs(sum(r.weights) + r.burn - 1) < 1e-9); assert.ok(r.burn > -1e-9);
  }
});

test('ten reskins of one game pay like three', () => {
  const ten = Array.from({ length: 10 }, (_, i) => G('a' + i, 'K1', 200 + i)), one = [G('b', 'K2', 200)];
  const people = [...ten.flatMap((g) => plays(g.id, 36, 4)), ...plays('b', 36, 4)];
  const r = score(world({ games: [...ten, ...one], machines: [M('x', 'P1', 100)], res: {}, people }));
  assert.ok(Math.abs(r.weights.K1 / r.weights.K2 - 3) < 1e-6);
});

test('one seat cannot stuff the ballot: only its first few plays count', () => {
  const r = score(world({ games: [G('a', 'K1', 200)], machines: [M('x', 'P1', 100)], res: {}, people: plays('a', 200, 0, 1) }));
  assert.equal(r.games[0].people.n, PARAMS.perPlayer); assert.equal(r.games[0].state, 'waiting for people');
});

test('plays from the open arcade move nothing, however many there are; they are counted beside the seats', () => {
  const games = [G('a', 'K1', 200)], machines = [M('x', 'P1', 100)];
  const farm = score(world({ games, machines, res: {}, people: plays('a', 5000, 0, 2000, true) }));      // a maker's script, two thousand browsers
  assert.deepEqual(farm.weights, {}); assert.equal(farm.burn, 1); assert.equal(farm.games[0].state, 'waiting for people');
  assert.equal(farm.games[0].open.n, 5000); assert.equal(farm.games[0].people.n, 0);
  const seated = plays('a', 36, 4), both = score(world({ games, machines, res: {}, people: [...seated, ...plays('a', 0, 5000, 2000, true).map((p) => ({ ...p, seed: 'o' + p.seed }))] }));
  assert.equal(both.weights.K1, score(world({ games, machines, res: {}, people: seated })).weights.K1);  // nor can a rival's script sink a game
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
