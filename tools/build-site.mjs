// Puts together what the website serves besides its own pages:
//   site/lib/      the console, exactly as the validator runs it
//   site/pool/     every filed game and machine, named by its sha256
//   site/data/     the latest epoch (what was scored and the weights) and the chain snapshot
// Usage: node tools/build-site.mjs [epoch.json] [poolDir] [chain.json]
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runEpoch } from '../validator/epoch.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const site = resolve(root, 'site');
let [epochPath, poolDir, chainPath] = process.argv.slice(2);

mkdirSync(resolve(site, 'lib'), { recursive: true });
cpSync(resolve(root, 'console/console.mjs'), resolve(site, 'lib/console.mjs'));
cpSync(resolve(root, 'console/load.mjs'), resolve(site, 'lib/load.mjs'));
for (const ref of ['blind', 'centre']) cpSync(resolve(root, `pool/machines/${ref}.js`), resolve(site, `lib/${ref}.js`));   // the two reference tappers that measure luck

let out, sources = null;
const cached = resolve(site, 'data/latest.json');
if (epochPath === '--keep' && existsSync(cached)) { console.log('site libs refreshed; kept the epoch already in site/data'); process.exit(0); }
if (epochPath && existsSync(epochPath)) out = JSON.parse(readFileSync(epochPath, 'utf8'));
else {                                   // nothing on chain yet: score what is in the repo, with nobody having played
  const filed = JSON.parse(readFileSync(resolve(root, 'tests/filed.local.json'), 'utf8'));
  const r = runEpoch(filed, [], resolve(root, 'tests')); out = r.out; sources = r.sources; out.local = true;
}
rmSync(resolve(site, 'pool'), { recursive: true, force: true }); mkdirSync(resolve(site, 'pool'), { recursive: true });
if (sources) for (const [h, src] of Object.entries(sources)) writeFileSync(resolve(site, 'pool', h + '.js'), src);
else if (poolDir) for (const f of readdirSync(poolDir)) cpSync(resolve(poolDir, f), resolve(site, 'pool', f));

// The page needs the results, not every replayed play.
const slim = { ...out, input: undefined, rawPlays: undefined, at: out.at || Math.floor(Date.now() / 1000) };
mkdirSync(resolve(site, 'data'), { recursive: true });
writeFileSync(resolve(site, 'data/latest.json'), JSON.stringify(slim));
writeFileSync(resolve(site, 'data/epoch.json'), JSON.stringify(out));       // the whole epoch, for anyone who wants to score it again
if (chainPath && existsSync(chainPath)) cpSync(chainPath, resolve(site, 'data/chain.json'));
else if (!existsSync(resolve(site, 'data/chain.json'))) writeFileSync(resolve(site, 'data/chain.json'), JSON.stringify({ netuid: null }));
console.log('site built:', out.games.length, 'games,', out.machines.length, 'machines, epoch', out.epoch, out.local ? '(local, not from chain)' : '');
