// GET /api/file/<sha256>: a filed game or machine, exactly as filed.
import { json, ready } from '../../_lib.js';
export async function onRequestGet({ params, env }) {
  if (!env.DB) return json({ why: 'no database' }, 503);
  const hash = String(params.hash || '').replace(/\.js$/, '');
  if (!/^[0-9a-f]{64}$/.test(hash)) return json({ why: 'not a sha256' }, 400);
  await ready(env);
  const row = await env.DB.prepare('SELECT src FROM files WHERE hash = ?').bind(hash).first();
  if (!row) return json({ why: 'no such file' }, 404);
  return new Response(row.src, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=31536000, immutable', 'access-control-allow-origin': '*' } });
}
