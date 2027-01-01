// POST /api/seat  { k, session }     ->  { ok, id }        a person opens their seat link
// POST /api/seat  { door, session }  ->  { ok, id, k }     a person opens a door link: the browser is given a seat of its own
// If the seat is real, the rounds this browser already played in the open arcade become the seat's
// rounds, so nobody has to play again. A door is one link for a known group (a team, the judges):
// it gives out a fixed number of seats and then closes.
import { json, hex, now, ready, sha, seatOf, seatKey } from '../_lib.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ why: 'no database' }, 503);
  let b; try { b = await request.json(); } catch { return json({ why: 'not JSON' }, 400); }
  await ready(env);
  let id = await seatOf(env, b && b.k), k;
  if (!id && b && typeof b.door === 'string' && /^[0-9a-f]{16}$/.test(b.door)) {
    const door = await env.DB.prepare('UPDATE doors SET seats = seats - 1 WHERE code = ? AND seats > 0 RETURNING label').bind(b.door).first();
    if (!door) return json({ why: 'this door is closed' }, 403);
    id = hex(crypto.getRandomValues(new Uint8Array(6)));
    await env.DB.prepare('INSERT INTO seats (id, label, at) VALUES (?, ?, ?)').bind(id, door.label, now()).run();
    k = await seatKey(env, id);
  }
  if (!id) return json({ why: 'no such seat' }, 403);
  if (typeof b.session === 'string' && /^[0-9a-f]{8,64}$/.test(b.session))
    await env.DB.prepare('UPDATE plays SET seat = ? WHERE session = ? AND seat IS NULL').bind(id, (await sha(b.session)).slice(0, 16)).run();
  return json({ ok: true, id, ...(k ? { k } : {}) });
}
