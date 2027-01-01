// Takes the arcade's address down without deleting anything: node tools/stop-site.mjs "<why>"
// It writes functions/_middleware.js, which answers every request with one small page. The database,
// the plays and every file stay. To bring the site back, delete that file (and .github/stop-now) and push.
import { writeFileSync } from 'node:fs';
const why = (process.argv[2] || 'The hackathon this was built for has published its results.').replace(/[<>`$\\]/g, '');
const page = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Insert Human: stopped</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#ffd23f;color:#0b0d0c;font:700 22px/1.4 system-ui,sans-serif;text-align:center">
<main style="padding:24px"><p>Insert Human is switched off.</p><p style="font-weight:400;font-size:16px">${why}</p>
<p style="font-weight:400;font-size:16px"><a style="color:inherit" href="https://github.com/AK-deploy/insert-human">The code, the film and every published epoch</a></p></main></body></html>`;
writeFileSync(new URL('../functions/_middleware.js', import.meta.url), `// Written by tools/stop-site.mjs on ${new Date().toISOString().slice(0, 10)}. Delete this file and push to bring the site back.
const PAGE = ${JSON.stringify(page)};
export const onRequest = () => new Response(PAGE, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
`);
console.log('functions/_middleware.js written: every address now answers 503 with a short page');
