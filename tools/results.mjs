// Has HackQuest recorded the winners of the hackathon this entry is in?   node tools/results.mjs
// It asks HackQuest's public API for the projects of the 2026 Bittensor Global Hackathon that carry
// a winner record or a reward, and prints one JSON line:
//   { published, winners: [{ name, place, prize }], ours, checked }
// published is true only when at least one project carries such a record. A date passing is not a result.
const HACKATHON = '1ca13dd3-92b5-424a-ac58-77d2a4083b11', OURS = 'Insert Human';
const Q = 'query P($filter: ProjectFilterInput!, $page: Int, $limit: Int) { projects(filter: $filter, page: $page, limit: $limit) { data { name winner { name place prize type } rewards { name } } total } }';
const rows = [];
for (let page = 1; page < 40; page++) {
  const r = await fetch('https://api.hackquest.io/graphql', { signal: AbortSignal.timeout(60000), method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://www.hackquest.io', 'user-agent': 'Mozilla/5.0' },
    body: JSON.stringify({ query: Q, variables: { page, limit: 50, filter: { orderBy: [{ updatedAt: 'desc' }], hackathonId: HACKATHON } } }) });
  // an answer that cannot be read is never a result: say so and end
  let j = null; try { j = JSON.parse(await r.text()); } catch { /* not JSON */ }
  if (!r.ok || !j || j.errors || !j.data) { console.log(JSON.stringify({ published: false, error: (j && j.errors && j.errors[0] && j.errors[0].message) || 'status ' + r.status, checked: rows.length })); process.exit(0); }
  const p = j.data.projects; rows.push(...p.data);
  if (!p.data.length || rows.length >= p.total) break;
  await new Promise((s) => setTimeout(s, 500));
}
const some = (x) => (Array.isArray(x) ? x.length > 0 : !!x);
const won = rows.filter((p) => some(p.winner) || some(p.rewards));
const line = (p) => ({ name: p.name, winner: p.winner, rewards: p.rewards });
console.log(JSON.stringify({ published: won.length > 0, winners: won.map(line), ours: won.some((p) => p.name === OURS) ? line(won.find((p) => p.name === OURS)) : null, checked: rows.length }));
