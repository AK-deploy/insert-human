// The arcade. A game is already running when you arrive. Tap the screen and you are the measurement.
import { makeScreen } from './screen.js';
import { load, source, duel, number, pct, chrome, K, R } from './common.js';

chrome('/');
const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
let session = ''; try { session = localStorage.getItem('ih-session') || hex(16); localStorage.setItem('ih-session', session); } catch { session = hex(16); }

// A seat is a link the validator gives to one person it has invited (or a door link, for a known
// group: each browser that opens it gets a seat of its own). Plays from a seat move the weights;
// everyone else's are kept and shown. The link is taken out of the address at once, so it is not
// passed on by accident with a shared page.
let seat = ''; try { seat = localStorage.getItem('ih-seat') || ''; } catch { /* no storage */ }
const q = new URLSearchParams(location.search), offered = q.get('k'), door = q.get('door');
if (offered || (door && !seat)) {                    // a door link gives this browser a seat of its own, once
  const got = await fetch('/api/seat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(offered ? { k: offered, session } : { door, session }) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (got && got.ok) { seat = offered || got.k; try { localStorage.setItem('ih-seat', seat); } catch { /* no storage */ } }
}
if (offered || door) { const u = new URL(location.href); u.searchParams.delete('k'); u.searchParams.delete('door'); history.replaceState(null, '', u); }
if (seat) $('seat').textContent = 'Seat ' + seat.slice(0, 4);

const { latest, chain } = await load();
// A visitor first meets the game that holds the widest gap between people and machines, by the
// subnet's own score. Before people have played, a fixed order stands in: the ones a person sees
// fastest come first. Fallen games come last.
const want = new URLSearchParams(location.search).get('game');
const easy = ['walker', 'mirror', 'chase', 'shell', 'blink', 'ghost'];
const rank = (g) => (g.id === want ? -1e9 : g.bits > 0 ? -g.bits : 1 + (easy.indexOf(g.id) < 0 ? 50 : easy.indexOf(g.id)) + (g.state === 'fallen' ? 100 : 0));
const games = latest.games.filter((g) => g.state !== 'refused' && g.state !== 'retired').sort((a, b) => rank(a) - rank(b));
const machines = latest.machines.filter((m) => m.state === 'live').sort((a, b) => b.score - a.score).slice(0, 3);
const rounds = [];
let at = 0, busy = false;

// Two big numbers: people against the best machine. Until somebody has played there is nothing to show.
if (latest.line.people === null) { $('duel').hidden = true; $('tally').hidden = true; } else duel($('duel'), latest.line.people, latest.line.machine);
if (chain && chain.netuid !== null && chain.netuid !== undefined) $('net').textContent = 'Bittensor testnet, subnet ' + chain.netuid;
clock(); setInterval(clock, 1000);
function clock() {
  if (!chain || !chain.at || chain.blocksToNextEpoch === undefined) return;
  let s = Math.round(chain.at + chain.blocksToNextEpoch * 12 - Date.now() / 1000);
  const tempo = (chain.tempo || 360) * 12; while (s < 0) s += tempo;
  $('clock').textContent = 'Next exam in ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

const main = await makeScreen($('screen'), { label: 'Game screen. Tap to play.' });
const minis = [];
for (const m of machines) {
  const box = document.createElement('div'); box.className = 'mini';
  const scr = document.createElement('div'); scr.className = 'screen';
  const name = document.createElement('span'); name.textContent = m.id;
  box.append(scr, name); $('minis').append(box);
  minis.push({ m, screen: null, el: scr });
}

async function idle() {
  const g = games[at % games.length];
  $('say').textContent = g.say;
  main.attract(await source(g.hash), 'idle' + at);
}
main.onwake = () => { if (!busy) play(); };

async function play() {
  busy = true;
  const g = games[at % games.length], src = await source(g.hash);
  const round = await fetch('/api/round?game=' + g.hash).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const seed = (round && round.seed) || hex(32);
  $('say').textContent = g.say;
  let mine = null;
  try { mine = await main.play(src, seed); } catch { mine = null; }
  if (!mine) { at++; busy = false; idle(); return; }
  if (round) fetch('/api/play', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ game: g.hash, seed, token: round.token, taps: mine.taps, session, seat }) }).catch(() => {});
  await wait(600);
  // the same round, played by every machine on file
  $('minis').hidden = false;
  $('say').textContent = (mine.pass ? 'You got it.' : mine.taps.length ? 'The answer is marked in yellow.' : 'Too late. The answer is in yellow.') + ' Now the machines.';
  const theirs = await Promise.all(minis.map(async (x) => {
    try {
      if (!x.screen) x.screen = await makeScreen(x.el, { label: x.m.id + ' playing your round' });
      return await x.screen.machine(src, await source(x.m.hash), seed, 5);
    } catch { return { pass: false }; }
  }));
  rounds.unshift({ g, me: mine.pass, them: theirs.map((t) => t.pass) });
  draw();
  await wait(1200);
  at++; busy = false; idle();
}

function draw() {
  document.querySelector('.play').classList.remove('fresh'); $('duel').hidden = false; $('tally').hidden = false;
  const me = rounds.filter((r) => r.me).length;
  const best = Math.max(0, ...machines.map((_, i) => rounds.filter((r) => r.them[i]).length));
  // after your first round the two big numbers are yours: rounds you won, rounds the best machine won
  $('duel').innerHTML = '<div><canvas></canvas><span>you</span></div><div class="m"><canvas></canvas><span>best machine</span></div>';
  const [a, b] = $('duel').querySelectorAll('canvas');
  number(a, String(me).padStart(2, ' '), K); number(b, String(best).padStart(2, ' '), R);
  $('duel').setAttribute('aria-label', 'You passed ' + me + ' of ' + rounds.length + '. The best machine passed ' + best + ' of ' + rounds.length + '.');
  const n = rounds.length + (rounds.length === 1 ? ' round' : ' rounds');
  const lead = me > best ? 'You lead.' : me < best ? 'The machines lead.' : 'Level.';            // the thing to play for
  $('tally').textContent = 'of ' + n + '. ' + lead + (latest.line.people === null ? ''
    : ' Everyone so far: people ' + pct(latest.line.people) + '%, best machine ' + pct(latest.line.machine) + '%');
  const sq = (on, cls, title) => '<i class="sq' + cls + (on ? ' on' : '') + '" title="' + title + '"></i>';
  $('rounds').innerHTML = '<li class="head"><span></span><span>you</span><span class="m">machines</span></li>' + rounds.slice(0, 8).map((r) =>
    '<li><span>' + r.g.name + '</span><span>' + sq(r.me, '', 'you ' + (r.me ? 'passed' : 'failed')) + '</span><span>' +
    r.them.map((t, i) => sq(t, ' m', machines[i].id + (t ? ' passed' : ' failed'))).join('') + '</span></li>').join('');
}

idle();
