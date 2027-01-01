// Fetches every human play the arcade has stored: node tools/fetch-plays.mjs <site url> <out.json>
import { writeFileSync } from 'node:fs';
const [base, out] = process.argv.slice(2);
const plays = []; let since = 0;
for (let page = 0; page < 200; page++) {
  const r = await fetch(base.replace(/\/$/, '') + '/api/plays?since=' + since);
  if (!r.ok) throw new Error('plays: ' + r.status);
  const j = await r.json(); plays.push(...j.plays);
  if (!j.next) break; since = j.next;
}
writeFileSync(out, JSON.stringify(plays));
console.log(plays.length, 'plays');
