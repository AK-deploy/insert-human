// POST /api/play  { game, seed, token, taps, session, seat? }  ->  { ok, counts }
// Stores one play. Nothing is judged here: the validator replays it. A play with a valid seat moves
// the weights; any other play is kept and shown, and moves nothing.
import { json, now, ready, secret, sign, sha, cleanPlay, seatOf } from '../_lib.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ why: 'no database' }, 503);
  let body; try { body = await request.json(); } catch { return json({ why: 'not JSON' }, 400); }
  const { play, why } = cleanPlay(body);
  if (!play) return json({ why }, 400);
  await ready(env);
  const [exp, mac] = play.token.split('.');
  if (!(Number(exp) >= now()) || mac !== await sign(await secret(env), play.game + '|' + play.seed + '|' + exp)) return json({ why: 'this round was not handed out here, or is too old' }, 403);
  // Who is playing is kept only as a salted hash that changes daily: enough to stop one address flooding, not enough to know anyone.
  const day = Math.floor(now() / 86400), who = (await sha((request.headers.get('cf-connecting-ip') || '') + '|' + day + '|' + (await secret(env)))).slice(0, 16);
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM plays WHERE who = ? AND at > ?').bind(who, now() - 3600).first();
  if (recent && recent.n >= 240) return json({ why: 'too many plays from here this hour' }, 429);
  const session = (await sha(play.session)).slice(0, 16);
  const seat = play.seat ? await seatOf(env, play.seat) : null;
  await env.DB.prepare('INSERT OR IGNORE INTO plays (game, seed, taps, session, who, at, seat) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(play.game, play.seed, JSON.stringify(play.taps), session, who, now(), seat).run();
  return json({ ok: true, counts: !!seat });
}
