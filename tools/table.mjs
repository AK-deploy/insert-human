// Prints the measured table from an epoch file, and can write it into the README between its markers.
//   node tools/table.mjs epoch.json [--write README.md]
import { readFileSync, writeFileSync } from 'node:fs';
const [file, flag, readme] = process.argv.slice(2);
const e = JSON.parse(readFileSync(file, 'utf8'));
const games = e.games.filter((g) => g.state !== 'refused' && g.state !== 'copy');
const ms = e.machines.filter((m) => m.state === 'live');
let t = '| Game | Blind tapper | ' + ms.map((m) => m.id).join(' | ') + ' | People |\n|---|---|' + ms.map(() => '---').join('|') + '|---|\n';
for (const g of games) {
  const cell = (m) => { const r = (g.machines || []).find((x) => x.hash === m.hash); return r ? `${r.k} of ${r.n}${r.cold ? '' : ' (had seen it)'}` : ''; };
  const n = e.input ? (e.input.blind[g.hash] || {}).n : 100;
  t += `| ${g.name} | ${Math.round(g.chance * n)} of ${n} | ${ms.map(cell).join(' | ')} | ${g.people && g.people.n ? g.people.k + ' of ' + g.people.n : 'no plays yet'} |\n`;
}
t += `\nEpoch ${e.epoch}${e.netuid !== null && e.netuid !== undefined ? ', subnet ' + e.netuid : ', local run'}, rounds from block hash ${String(e.blockHash).slice(0, 10)}. "Had seen it": the machine was filed after the game, so the result earns it nothing.\n`;
console.log(t);
if (flag === '--write') {
  const s = readFileSync(readme, 'utf8'), a = s.indexOf('<!-- table:machines -->'), b = s.indexOf('<!-- /table -->');
  writeFileSync(readme, s.slice(0, a) + '<!-- table:machines -->\n' + t + s.slice(b));
}
