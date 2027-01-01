// POST /api/push  { latest, epoch, chain, files: { <sha256>: <source> } }
// The validator's job publishes an epoch: what the pages show, the whole epoch for anyone
// who wants to score it again, and every filed game and machine by its hash.
import { json, ready, sha } from '../_lib.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB || !env.PUSH_KEY_SHA256) return json({ why: 'not set up' }, 503);
  const key = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!key || (await sha(key)) !== env.PUSH_KEY_SHA256) return json({ why: 'wrong key' }, 403);
  let b; try { b = await request.json(); } catch { return json({ why: 'not JSON' }, 400); }
  await ready(env);
  const put = (k, v) => env.DB.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind('doc:' + k, JSON.stringify(v)).run();
  for (const k of ['latest', 'epoch', 'chain']) if (b[k] && typeof b[k] === 'object') await put(k, b[k]);
  let files = 0;
  for (const [hash, src] of Object.entries(b.files || {})) {
    if (typeof src !== 'string' || src.length > 12000 || (await sha(src)) !== hash) continue;   // a file is stored only under its own hash
    await env.DB.prepare('INSERT OR IGNORE INTO files (hash, src) VALUES (?, ?)').bind(hash, src).run(); files++;
  }
  return json({ ok: true, files });
}
