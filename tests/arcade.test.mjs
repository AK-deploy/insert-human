// The arcade's server, end to end, against a real SQL database in memory.
// Cloudflare's D1 is SQLite; this file stands in for it with Node's own SQLite (Node 22.5 or later).
// On an older Node the tests here are skipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { forget, sha } from '../functions/_lib.js';
import { onRequestGet as round } from '../functions/api/round.js';
import { onRequestPost as play } from '../functions/api/play.js';
import { onRequestGet as plays } from '../functions/api/plays.js';
import { onRequestPost as claim } from '../functions/api/seat.js';
import { onRequestPost as mint, onRequestGet as seats, onRequestDelete as end } from '../functions/api/seats.js';

let sqlite = null; try { sqlite = await import('node:sqlite'); } catch { /* older Node */ }
const skip = sqlite ? false : 'needs node:sqlite';

function database(before) {
  const db = new sqlite.DatabaseSync(':memory:'); if (before) db.exec(before);
  const st = (sql, args = []) => ({
    bind: (...a) => st(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { db.prepare(sql).run(...args); return { success: true }; },
  });
  return { prepare: (sql) => st(sql), batch: async (list) => { for (const s of list) await s.run(); }, raw: db };
}
const G = 'c'.repeat(64), KEY = 'the-validator-key';
const world = async (before) => { forget(); return { DB: database(before), PUSH_KEY_SHA256: await sha(KEY) }; };
const get = (env, fn, path) => fn({ env, request: new Request('https://x' + path) }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
const post = (env, fn, path, body, key) => fn({ env, request: new Request('https://x' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body) }) }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
const oneRound = async (env, extra = {}) => { const r = await get(env, round, '/api/round?game=' + G); return { game: G, seed: r.seed, token: r.token, taps: [[40, 64, 64]], session: 'abcdef0123456789', ...extra }; };

test('an open play is stored and moves nothing; a play from a seat counts', { skip }, async () => {
  const env = await world();
  const open = await post(env, play, '/api/play', await oneRound(env));
  assert.equal(open.status, 200); assert.equal(open.counts, false);
  const made = await post(env, mint, '/api/seats', { n: 2, label: 'team' }, KEY);
  assert.equal(made.seats.length, 2);
  const seated = await post(env, play, '/api/play', await oneRound(env, { seat: made.seats[0].k, session: 'ffffffff00000000' }));
  assert.equal(seated.counts, true);
  const all = (await get(env, plays, '/api/plays')).plays;
  assert.deepEqual(all.map((p) => p.seat), [null, made.seats[0].id]);
  assert.ok(!JSON.stringify(all).includes(made.seats[0].k));                      // the link itself is never published
});

test('nobody can make a seat without the validator\'s key, or invent one', { skip }, async () => {
  const env = await world();
  assert.equal((await post(env, mint, '/api/seats', { n: 1 })).status, 403);
  assert.equal((await post(env, mint, '/api/seats', { n: 1 }, 'a guess')).status, 403);
  const { seats: [s] } = await post(env, mint, '/api/seats', { n: 1 }, KEY);
  const forged = s.id + '.' + '0'.repeat(32), other = 'aaaaaaaaaaaa.' + s.k.split('.')[1];
  for (const k of [forged, other, '', 'x']) {
    assert.equal((await post(env, claim, '/api/seat', { k, session: 'abcdef0123456789' })).status, 403);
    assert.equal((await post(env, play, '/api/play', await oneRound(env, { seat: k }))).counts, false);
  }
  assert.ok((await get(env, plays, '/api/plays')).plays.every((p) => p.seat === null));
});

test('opening a seat link adopts the rounds that browser already played, and only those', { skip }, async () => {
  const env = await world();
  await post(env, play, '/api/play', await oneRound(env));                                            // this browser, before it had a seat
  await post(env, play, '/api/play', await oneRound(env, { session: '1111111111111111' }));           // somebody else
  const { seats: [s] } = await post(env, mint, '/api/seats', { n: 1 }, KEY);
  assert.equal((await post(env, claim, '/api/seat', { k: s.k, session: 'abcdef0123456789' })).id, s.id);
  assert.deepEqual((await get(env, plays, '/api/plays')).plays.map((p) => p.seat), [s.id, null]);
  assert.equal((await get(env, seats, '/api/seats')).seats[0].plays, 1);
});

test('a seat the validator ends stops counting, and so do the plays it already made', { skip }, async () => {
  const env = await world();
  const { seats: [s] } = await post(env, mint, '/api/seats', { n: 1 }, KEY);
  assert.equal((await post(env, play, '/api/play', await oneRound(env, { seat: s.k }))).counts, true);
  const gone = (key) => end({ env, request: new Request('https://x/api/seats?id=' + s.id, { method: 'DELETE', headers: key ? { authorization: 'Bearer ' + key } : {} }) }).then((r) => r.status);
  assert.equal(await gone(''), 403); assert.equal(await gone(KEY), 200);
  assert.equal((await post(env, play, '/api/play', await oneRound(env, { seat: s.k }))).counts, false);
  assert.ok((await get(env, plays, '/api/plays')).plays.every((p) => p.seat === null));
});

test('a door gives each browser a seat of its own, and closes when its seats are gone', { skip }, async () => {
  const env = await world();
  assert.equal((await post(env, mint, '/api/seats', { door: 2, label: 'judges' })).status, 403);              // only the validator opens a door
  const { door } = await post(env, mint, '/api/seats', { door: 2, label: 'judges' }, KEY);
  await post(env, play, '/api/play', await oneRound(env));                                                       // played before opening the link
  const a = await post(env, claim, '/api/seat', { door, session: 'abcdef0123456789' }), b = await post(env, claim, '/api/seat', { door, session: '2222222222222222' });
  assert.ok(a.k && b.k && a.id !== b.id);
  assert.equal((await post(env, claim, '/api/seat', { door, session: '3333333333333333' })).status, 403);       // the third browser finds it closed
  assert.equal((await post(env, claim, '/api/seat', { door: '0'.repeat(16), session: '3333333333333333' })).status, 403);
  assert.equal((await post(env, play, '/api/play', await oneRound(env, { seat: b.k, session: '2222222222222222' }))).counts, true);
  assert.deepEqual((await get(env, plays, '/api/plays')).plays.map((p) => p.seat), [a.id, b.id]);
  const listed = await get(env, seats, '/api/seats');
  assert.equal(listed.doors[0].left, 0); assert.ok(!JSON.stringify(listed).includes(door));                    // the door's code is never published
});

test('a round that was not handed out here, or was changed, is refused; the same round is stored once', { skip }, async () => {
  const env = await world();
  const r = await oneRound(env);
  assert.equal((await post(env, play, '/api/play', { ...r, seed: 'd'.repeat(64) })).status, 403);
  assert.equal((await post(env, play, '/api/play', { ...r, token: '9999999999.' + 'a'.repeat(64) })).status, 403);
  await post(env, play, '/api/play', r); await post(env, play, '/api/play', r);
  assert.equal((await get(env, plays, '/api/plays')).plays.length, 1);
});

test('a database from before seats existed is brought up to date, and its plays stay open plays', { skip }, async () => {
  const env = await world("CREATE TABLE plays (id INTEGER PRIMARY KEY AUTOINCREMENT, game TEXT NOT NULL, seed TEXT NOT NULL UNIQUE, taps TEXT NOT NULL, session TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL); INSERT INTO plays (game, seed, taps, session, who, at) VALUES ('" + G + "', '" + 'e'.repeat(64) + "', '[]', 's', 'w', 1);");
  const all = (await get(env, plays, '/api/plays')).plays;
  assert.equal(all.length, 1); assert.equal(all[0].seat, null);
});
