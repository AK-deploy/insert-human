// POST /api/seats  { n, label }  ->  { seats: [{ id, k }] }      (the validator's key) one link per person
// POST /api/seats  { door: n, label }  ->  { door }               (the validator's key) one link for a known group: n seats, then it closes
// GET  /api/seats                 ->  { seats: [{ id, label, at, plays }] }   (public: how many seats, and how much each has played)
// DELETE /api/seats?id=<id>                                       (the validator's key) ends a seat: its plays stop counting
// The validator makes seats and gives each link to one person it knows. Nothing about the person is stored.
import { json, hex, now, ready, sha, seatKey } from '../_lib.js';

async function keyed(request, env) {
  if (!env.DB || !env.PUSH_KEY_SHA256) return json({ why: 'not set up' }, 503);
  const key = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  return key && (await sha(key)) === env.PUSH_KEY_SHA256 ? null : json({ why: 'wrong key' }, 403);
}

export async function onRequestPost({ request, env }) {
  const no = await keyed(request, env); if (no) return no;
  let b; try { b = await request.json(); } catch { b = {}; }
  await ready(env);
  const label = String(b.label || '').replace(/[^a-z0-9 -]/gi, '').slice(0, 24);
  if (b.door) {
    const code = hex(crypto.getRandomValues(new Uint8Array(8)));
    await env.DB.prepare('INSERT INTO doors (code, label, seats, at) VALUES (?, ?, ?, ?)').bind(code, label, Math.max(1, Math.min(50, Number(b.door) || 1)), now()).run();
    return json({ door: code });
  }
  const n = Math.max(1, Math.min(50, Number(b.n) || 1)), seats = [];
  for (let i = 0; i < n; i++) {
    const id = hex(crypto.getRandomValues(new Uint8Array(6)));
    await env.DB.prepare('INSERT INTO seats (id, label, at) VALUES (?, ?, ?)').bind(id, label, now()).run();
    seats.push({ id, k: await seatKey(env, id) });
  }
  return json({ seats });
}

export async function onRequestGet({ env }) {
  if (!env.DB) return json({ why: 'no database' }, 503);
  await ready(env);
  const { results } = await env.DB.prepare('SELECT s.id, s.label, s.at, (SELECT COUNT(*) FROM plays p WHERE p.seat = s.id) AS plays FROM seats s ORDER BY s.at, s.id').all();
  const doors = await env.DB.prepare('SELECT label, seats AS left, at FROM doors ORDER BY at').all();   // never the codes
  return json({ seats: results, doors: doors.results });
}

export async function onRequestDelete({ request, env }) {
  const no = await keyed(request, env); if (no) return no;
  await ready(env);
  const id = new URL(request.url).searchParams.get('id') || '';
  await env.DB.prepare('DELETE FROM seats WHERE id = ?').bind(id).run();
  await env.DB.prepare('UPDATE doors SET seats = 0 WHERE code = ?').bind(id).run();                       // or close a door
  return json({ ok: true });
}
