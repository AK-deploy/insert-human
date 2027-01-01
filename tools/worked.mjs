// One epoch's arithmetic, written out: every game's numbers, every machine's, the two pots, the weights.
//   node tools/worked.mjs epoch.json [--write docs/MECHANISM.md]     (between <!-- worked --> and <!-- /worked -->)
import { readFileSync, writeFileSync } from 'node:fs';
const [file, flag, doc] = process.argv.slice(2);
const e = JSON.parse(readFileSync(file, 'utf8')), P = e.params;
const f = (x, d = 2) => (x === null || x === undefined ? '' : Number(x).toFixed(d)), pc = (x) => (100 * x).toFixed(1) + '%';
const all = (e.rawPlays || []).filter((p) => e.games.some((g) => g.hash === p.game)), plays = all.filter((p) => p.seat), seats = new Set(plays.map((p) => p.seat));
const standin = plays.some((p) => String(p.seat).startsWith('standin'));
const where = e.netuid === null || e.netuid === undefined ? 'a local run, not on chain' : `subnet ${e.netuid}, block ${e.block}`;
let t = `Epoch ${e.epoch}, ${where}. ${plays.length} plays from ${seats.size} seat${seats.size === 1 ? '' : 's'} (invited people), and ${all.length - plays.length} from the open arcade, which move nothing${standin ? '. **These plays are stand-ins made by a script (`tests/standin.mjs`), to show the arithmetic; nobody played them**' : ''}.\n\n`;
t += '| Game | People pass | lower bound | Best machine, or luck | upper bound | Gap | Bits | Seconds | Credit | State |\n|---|---|---|---|---|---|---|---|---|---|\n';
for (const g of e.games) {
  if (!g.people) { t += `| ${g.name || g.id} | | | | | | | | | ${g.state} |\n`; continue; }
  const lucky = !g.best || g.chance >= g.best.k / g.best.n;
  t += `| ${g.name} | ${g.people.k} of ${g.people.n} | ${f(g.people.low)} | ${lucky ? `luck, ${pc(g.chance)}` : `${g.best.id}, ${g.best.k} of ${g.best.n}`} | ${f(g.q)} | ${f(g.gap)} | ${f(g.bits)} | ${f(g.people.seconds, 1)} | ${f(g.credit, 3)} | ${g.state} |\n`;
}
t += `\nGap = lower bound minus upper bound. Bits = KL(lower || upper). Credit = bits per second of a person's time, for standing games only.\n\n`;
const byMaker = new Map(); for (const g of e.games) if (g.credit > 0) byMaker.set(g.maker, [...(byMaker.get(g.maker) || []), g.credit]);
const credit = new Map([...byMaker].map(([m, c]) => [m, c.sort((a, b) => b - a).slice(0, P.topGames).reduce((a, b) => a + b, 0)])), total = [...credit.values()].reduce((a, b) => a + b, 0);
const short = (h) => (String(h).length > 12 ? String(h).slice(0, 6) + '…' : h);
t += `**Makers.** The maker pot is ${pc(P.makerPot)} of the epoch. It pays out the largest gap any standing game holds: ${pc(e.pots.makers / P.makerPot)} of the pot, which is ${pc(e.pots.makers)} of the epoch, split by credit (a maker's best ${P.topGames} games).\n\n`;
if (total > 0) { t += '| Maker | Credit | Weight |\n|---|---|---|\n'; for (const [m, c] of credit) t += `| ${short(m)} | ${f(c, 3)} | ${pc(e.pots.makers * c / total)} |\n`; t += '\n'; }
t += `**Machines.** The machine pot is ${pc(P.machinePot)} of the epoch. Each machine is paid its score: together ${pc(e.pots.machines / P.machinePot)} of the pot, which is ${pc(e.pots.machines)} of the epoch.\n\n`;
t += '| Machine | Games filed after it that people pass: rounds it wins, and how many of those no earlier machine wins | Score | Weight |\n|---|---|---|---|\n';
for (const m of e.machines) t += `| ${m.id} | ${(m.cold || []).map((c) => `${c.id} ${c.k} of ${c.n}, ${c.fresh} new of ${c.open} open`).join('; ') || 'none'} | ${f(m.score, 3)} | ${pc(P.machinePot * (m.score || 0))} |\n`;
t += `\nOn each game, in the order the machines were filed: the rounds still open are those no earlier credited machine wins; a machine's credit is how far its win rate on the open rounds (lower bound) stands above luck (upper bound), scaled to 0..1, times the share of rounds that were open. Its score is that credit averaged over every game people can do, each maker one voice.\n\n**Burned:** ${pc(e.burn)} of the epoch goes to UID 0.\n`;
console.log(t);
if (flag === '--write') { const s = readFileSync(doc, 'utf8'), a = s.indexOf('<!-- worked -->'), b = s.indexOf('<!-- /worked -->'); if (a < 0 || b < 0) throw new Error('markers not found in ' + doc); writeFileSync(doc, s.slice(0, a) + '<!-- worked -->\n' + t + s.slice(b)); }
