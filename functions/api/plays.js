// GET /api/plays?since=<id>  ->  { plays: [{ id, game, seed, taps, session, seat, at }], next }
// Every play ever stored, for anyone who wants to replay them: the validator does.
import { json, ready } from '../_lib.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ why: 'no database' }, 503);
  await ready(env);
  const since = Math.max(0, Number(new URL(request.url).searchParams.get('since')) || 0);
  const { results } = await env.DB.prepare('SELECT id, game, seed, taps, session, (SELECT s.id FROM seats s WHERE s.id = plays.seat) AS seat, at FROM plays WHERE id > ? ORDER BY id LIMIT 1000').bind(since).all();
  const plays = results.map((r) => ({ id: r.id, game: r.game, seed: r.seed, taps: JSON.parse(r.taps), session: r.session, seat: r.seat || null, at: r.at }));
  return json({ plays, next: plays.length === 1000 ? plays[plays.length - 1].id : null });
}
