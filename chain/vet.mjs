// Would the validator refuse this file? Ask before filing it.
//   node chain/vet.mjs <file.js> [game|machine]
// Exit 0: fine. Exit 1: refused, with the reasons.
import { readFileSync } from 'node:fs';
import { vet, compile, probeGame, probeMachine } from '../console/load.mjs';

const [path, kind] = process.argv.slice(2);
if (!path || (kind && kind !== 'game' && kind !== 'machine')) {
  console.error('use: node chain/vet.mjs <file.js> [game|machine]');
  process.exit(2);
}

function check() {
  const src = readFileSync(path, 'utf8');
  const text = vet(src);
  if (!text.ok) return text;
  const made = compile(src);
  const isMachine = kind ? kind === 'machine' : typeof made.act === 'function';
  return { ...(isMachine ? probeMachine(made) : probeGame(made)), is: isMachine ? 'machine' : 'game' };
}

let r;
try { r = check(); } catch (e) { r = { ok: false, why: [String((e && e.message) || e)] }; }
if (r.ok) console.log(`ok: ${path} is a ${r.is} the validator will load`);
else { console.error(`refused: ${path}`); for (const w of r.why) console.error(`  - ${w}`); process.exit(1); }
