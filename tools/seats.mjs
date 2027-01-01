// Seats: the people this validator has invited. A play moves the weights only if it comes from a seat.
//   IH_PUSH_KEY=... node tools/seats.mjs <site url> make <how many> [label]     prints one link per seat
//   IH_PUSH_KEY=... node tools/seats.mjs <site url> door <how many> [label]     prints one link for a known group: each browser
//                                                                                that opens it gets a seat, until that many are given
//   node tools/seats.mjs <site url>                                              lists the seats and how much each has played
//   IH_PUSH_KEY=... node tools/seats.mjs <site url> end <seat id>                ends a seat: its plays stop counting
// One link, one person. The key comes from the environment and is never printed. A link lets its holder play
// as that seat and nothing else, so send each one privately to someone you know.
const [base, what, a, b] = process.argv.slice(2);
if (!base) { console.error('use: node tools/seats.mjs <site url> [make <n> [label] | end <id>]'); process.exit(2); }
const site = base.replace(/\/$/, ''), key = process.env.IH_PUSH_KEY, auth = { authorization: 'Bearer ' + key };
if (what === 'make' || what === 'end' || what === 'door') {
  if (!key) { console.error('IH_PUSH_KEY is not set'); process.exit(2); }
  const r = what !== 'end'
    ? await fetch(site + '/api/seats', { method: 'POST', headers: { 'content-type': 'application/json', ...auth }, body: JSON.stringify(what === 'door' ? { door: Number(a) || 1, label: b || '' } : { n: Number(a) || 1, label: b || '' }) })
    : await fetch(site + '/api/seats?id=' + encodeURIComponent(a || ''), { method: 'DELETE', headers: auth });
  const j = await r.json();
  if (!r.ok) { console.error(r.status, j.why || ''); process.exit(1); }
  if (what === 'make') for (const s of j.seats) console.log(site + '/?k=' + s.k);
  else if (what === 'door') console.log(site + '/?door=' + j.door);
  else console.log('ended', a);
} else {
  const j = await (await fetch(site + '/api/seats')).json();
  for (const s of j.seats || []) console.log(s.id, String(s.plays).padStart(4), 'plays ', s.label);
  for (const d of j.doors || []) console.log('door', String(d.left).padStart(3), 'seats left ', d.label);
  console.log((j.seats || []).length, 'seats');
}
