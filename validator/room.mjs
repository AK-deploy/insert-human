// Runs one job in the fenced room (child.mjs) and returns its answer.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

export function room(job, { seconds = 60 } = {}) {
  const r = spawnSync(process.execPath, [
    '--permission', `--allow-fs-read=${resolve(root, 'console')}`, `--allow-fs-read=${here}`,
    '--max-old-space-size=256', resolve(here, 'child.mjs'),
  ], { input: JSON.stringify(job), env: {}, timeout: seconds * 1000, maxBuffer: 32 * 1024 * 1024, encoding: 'utf8' });
  if (r.error || r.status !== 0) return { ok: false, why: r.error ? (r.error.code === 'ETIMEDOUT' ? `stopped after ${seconds} s` : String(r.error.message)) : ('exit ' + r.status + ' ' + String(r.stderr).slice(-200)) };
  try { return JSON.parse(r.stdout); } catch { return { ok: false, why: 'no answer' }; }
}
