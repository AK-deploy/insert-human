// What the arcade's small endpoints share. No game or machine code ever runs here:
// the server hands out a round, stores the taps it is sent, and lists them. The validator
// replays every play itself, so a stored play that does not win simply counts as a fail.
//
// Anyone can play. A play moves the subnet's weights only if it comes from a seat: a link the
// validator gave to one person it invited and answers for. An open door would be farmed.

const HEX64 = /^[0-9a-f]{64}$/;
export const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*', ...extra } });
export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const now = () => Math.floor(Date.now() / 1000);

let upToDate = false;                                  // once per running copy of this code
export async function ready(env) {
  if (upToDate) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS plays (id INTEGER PRIMARY KEY AUTOINCREMENT, game TEXT NOT NULL, seed TEXT NOT NULL UNIQUE, taps TEXT NOT NULL, session TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS files (hash TEXT PRIMARY KEY, src TEXT NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS seats (id TEXT PRIMARY KEY, label TEXT NOT NULL, at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS doors (code TEXT PRIMARY KEY, label TEXT NOT NULL, seats INTEGER NOT NULL, at INTEGER NOT NULL)'),
  ]);
  // plays made before seats existed have no seat column: add it once
  const cols = await env.DB.prepare('PRAGMA table_info(plays)').all();
  if (!(cols.results || []).some((c) => c.name === 'seat')) { try { await env.DB.prepare('ALTER TABLE plays ADD COLUMN seat TEXT').run(); } catch { /* another request added it first */ } }
  upToDate = true;
}
export const forget = () => { upToDate = false; };     // for tests that start a new database
// One secret, made on first use and kept in the database, signs the rounds we hand out.
export async function secret(env) {
  let row = await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind('secret').first();
  if (!row) {
    const v = hex(crypto.getRandomValues(new Uint8Array(32)));
    await env.DB.prepare('INSERT OR IGNORE INTO kv (k, v) VALUES (?, ?)').bind('secret', v).run();
    row = await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind('secret').first();
  }
  return row.v;
}
export async function sign(key, text) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(text)));
}
// A seat link carries "<id>.<mac>". The id is public and is stored with each play; the mac is
// made with the server's secret, so nobody can invent a seat. Deleting a seat's row ends it.
const SEAT = /^[0-9a-f]{12}\.[0-9a-f]{32}$/;
export const seatKey = async (env, id) => id + '.' + (await sign(await secret(env), 'seat|' + id)).slice(0, 32);
export async function seatOf(env, k) {
  if (typeof k !== 'string' || !SEAT.test(k)) return null;
  const id = k.slice(0, 12);
  if (k !== await seatKey(env, id)) return null;
  return (await env.DB.prepare('SELECT id FROM seats WHERE id = ?').bind(id).first()) ? id : null;
}
export async function sha(text) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))); }

// A play as the page sends it. Returns the cleaned play, or a reason it is refused.
export function cleanPlay(b) {
  if (!b || typeof b !== 'object') return { why: 'not an object' };
  if (!HEX64.test(b.game || '')) return { why: 'game must be a sha256' };
  if (!HEX64.test(b.seed || '')) return { why: 'seed must be 64 hex characters' };
  if (typeof b.token !== 'string' || b.token.length > 200) return { why: 'token missing' };
  if (typeof b.session !== 'string' || !/^[0-9a-f]{8,64}$/.test(b.session)) return { why: 'session missing' };
  if (!Array.isArray(b.taps) || b.taps.length > 60) return { why: 'taps must be a short list' };
  const taps = [];
  for (const t of b.taps) {
    if (!Array.isArray(t) || t.length !== 3) return { why: 'a tap is [tick, x, y]' };
    const [k, x, y] = t.map((n) => Number(n));
    if (![k, x, y].every(Number.isInteger) || k < 0 || k > 240 || x < 0 || x > 127 || y < 0 || y > 127) return { why: 'tap out of range' };
    taps.push([k, x, y]);
  }
  return { play: { game: b.game, seed: b.seed, token: b.token, session: b.session, taps, seat: typeof b.seat === 'string' && b.seat.length < 64 ? b.seat : '' } };
}
export const isGame = (g) => HEX64.test(g || '');

// A stored document (the latest epoch, the chain snapshot), or 404.
export async function doc(env, key, maxAge = 30) {
  if (!env.DB) return json({ why: 'no database' }, 503);
  await ready(env);
  const row = await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind('doc:' + key).first();
  if (!row) return json({ why: 'nothing published yet' }, 404);
  return new Response(row.v, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=' + maxAge, 'access-control-allow-origin': '*' } });
}
