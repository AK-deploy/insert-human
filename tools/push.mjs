// Publishes an epoch to the site: node tools/push.mjs <site url> <epoch.json> <pool folder> [chain.json]
// The key comes from the environment (IH_PUSH_KEY); it is never printed.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const [base, epochPath, poolDir, chainPath] = process.argv.slice(2);
const key = process.env.IH_PUSH_KEY;
if (!base || !epochPath || !key) { console.error('use: IH_PUSH_KEY=... node tools/push.mjs <site url> <epoch.json> <pool folder> [chain.json]'); process.exit(2); }
const epoch = JSON.parse(readFileSync(epochPath, 'utf8'));
const latest = { ...epoch, input: undefined, rawPlays: undefined, at: Math.floor(Date.now() / 1000) };
const files = {};
if (poolDir && existsSync(poolDir)) for (const f of readdirSync(poolDir)) files[f.replace(/\.js$/, '')] = readFileSync(resolve(poolDir, f), 'utf8');
const body = { latest, epoch, files };
if (chainPath && existsSync(chainPath)) body.chain = { ...JSON.parse(readFileSync(chainPath, 'utf8')), at: latest.at };   // when the chain was read, for the page's countdown
const r = await fetch(base.replace(/\/$/, '') + '/api/push', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key }, body: JSON.stringify(body) });
console.log('published:', r.status, await r.text());
process.exit(r.ok ? 0 : 1);
