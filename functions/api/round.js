// GET /api/round?game=<sha256>  ->  { seed, token }
// A fresh random seed for one play, signed so that only rounds we handed out can be sent back.
import { json, hex, now, ready, secret, sign, isGame } from '../_lib.js';

export async function onRequestGet({ request, env }) {
  const game = new URL(request.url).searchParams.get('game');
  if (!isGame(game)) return json({ why: 'game must be a sha256' }, 400);
  if (!env.DB) return json({ why: 'no database' }, 503);
  await ready(env);
  const seed = hex(crypto.getRandomValues(new Uint8Array(32))), exp = now() + 600;
  const token = exp + '.' + await sign(await secret(env), game + '|' + seed + '|' + exp);
  return json({ seed, token });
}
