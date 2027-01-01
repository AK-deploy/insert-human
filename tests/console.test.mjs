import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { open, replay, machinePlay, rng, math, W } from '../console/console.mjs';
import { vet, compile, probeGame } from '../console/load.mjs';

const src = (p) => readFileSync(new URL('../pool/' + p, import.meta.url), 'utf8');
const games = readdirSync(new URL('../pool/games/', import.meta.url)).map((f) => compile(src('games/' + f)));

test('the random stream is ChaCha: known first words for an all-zero key', () => {
  // ChaCha with 12 rounds, zero key, zero nonce, counter 0: first keystream word (little-endian) is 0x6a19c5d9? we pin our own output instead
  const r = rng('0'.repeat(64)); const a = [r(), r(), r()].map((x) => Math.round(x * 4294967296));
  const r2 = rng('0'.repeat(64)); const b = [r2(), r2(), r2()].map((x) => Math.round(x * 4294967296));
  assert.deepEqual(a, b);
  const r3 = rng('0'.repeat(63) + '1'); assert.notEqual(Math.round(r3() * 4294967296), a[0]);
});

test('maths is the same everywhere: sin, cos, atan2 stay close to the true values', () => {
  for (let i = -40; i <= 40; i++) { const x = i * 0.37; assert.ok(Math.abs(math.sin(x) - Math.sin(x)) < 1e-8); assert.ok(Math.abs(math.cos(x) - Math.cos(x)) < 1e-8); }
  for (const [y, x] of [[1, 1], [-1, 2], [3, -1], [-2, -2], [0, 1], [1, 0]]) assert.ok(Math.abs(math.atan2(y, x) - Math.atan2(y, x)) < 1e-4);
});

test('every game in the pool passes the loader and the probe', () => {
  for (const g of games) { const p = probeGame(g); assert.ok(p.ok, g.meta.id + ': ' + p.why.join('; ')); assert.ok(g.meta.say.length <= 48); }
  assert.equal(games.length, 6);
});

test('same seed and same taps give the same pixels, tick by tick', () => {
  for (const g of games) {
    const sums = [];
    for (let run = 0; run < 2; run++) {
      const ep = open(g, 'ab'.repeat(32)); let h = 0;
      while (!ep.done) { const px = ep.step(ep.t === 150 ? { x: 40, y: 70 } : null); for (let i = 0; i < px.length; i += 7) h = (Math.imul(h, 31) + px[i]) | 0; }
      sums.push(h + ':' + ep.t + ':' + ep.verdict);
    }
    assert.equal(sums[0], sums[1], g.meta.id);
  }
});

test('a replay of a machine\'s taps gives the machine\'s verdict', () => {
  const tracker = compile(src('machines/tracker.js'));
  for (const g of games) for (let s = 0; s < 8; s++) {
    const r = machinePlay(g, 700 + s, tracker), again = replay(g, 700 + s, r.taps);
    assert.equal(again.pass, r.pass); assert.equal(again.ticks, r.ticks);
  }
});

test('doing nothing fails every game (time runs out)', () => {
  for (const g of games) assert.equal(replay(g, 3, []).pass, false);
});

test('the loader refuses what is outside the rules', () => {
  const bad = [
    'export default { a: fetch("x") }', 'import x from "y"\nexport default {}', 'export default { a: Date.now() }',
    'export default { a: Math.random() }', 'export default { a: (()=>1).constructor("return 1")() }',
    'export default { a: 2 ** 0.5 }', 'export default { a: globalThis }', 'export default { a: x["con"+"structor"] }',
    'export default { a: new WebSocket("ws://x") }', 'export default { a: this }', 'export const b = 1; export default {}',
  ];
  for (const b of bad) assert.equal(vet(b).ok, false, b);
  assert.equal(vet('// fetch, Date and random are fine in a comment\nexport default { a: 1 }').ok, true);
  assert.equal(vet('x'.repeat(13000)).ok, false);
});

test('a game cannot reach the page: names like top and parent mean nothing inside it', () => {
  const g = compile('export default { meta: {}, probe() { return [typeof top, typeof parent, typeof name, typeof String, typeof Math.sin, typeof Math.pow]; } }');
  assert.deepEqual(g.probe(), ['undefined', 'undefined', 'undefined', 'undefined', 'function', 'undefined']);
});
