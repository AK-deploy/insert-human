// Small things every page uses: the data, the mark (eleven dots walking), the dot-matrix board.
import { eachDot } from './font.js';

export const K = '#0b0d0c', Y = '#ffd23f', R = '#e23a2e';
// The validator publishes to /api; the files under /data and /pool are what the repository held when the site was built.
const first = async (urls, as) => { for (const u of urls) { try { const r = await fetch(u); if (r.ok) return await r[as](); } catch { /* try the next */ } } throw new Error('missing ' + urls[0]); };
export async function load() {
  const [latest, chain] = await Promise.all([first(['/api/latest', '/data/latest.json'], 'json'), first(['/api/chain', '/data/chain.json'], 'json').catch(() => ({}))]);
  return { latest, chain };
}
export const source = (hash) => first(['/pool/' + hash + '.js', '/api/file/' + hash], 'text');
export const pct = (x) => (x === null || x === undefined || Number.isNaN(x) ? '--' : String(Math.round(x * 100)));

// The mark: the walker from the Walker game, eleven dots, on a tiny black screen.
export function walker(canvas) {
  const g = canvas.getContext('2d'); canvas.width = 34; canvas.height = 34;
  const joints = (p) => {
    const bob = -1.2 * Math.abs(Math.sin(p)), hip = [0, bob], sh = [1, bob - 15], out = [[1.5, bob - 21], sh];
    for (let s = 0; s < 2; s++) { const q = p + s * Math.PI, ua = -0.55 * Math.sin(q), fa = ua + 0.35 + 0.3 * Math.max(0, Math.sin(q)); const el = [sh[0] + 7 * Math.sin(ua), sh[1] + 7 * Math.cos(ua)]; out.push(el, [el[0] + 7 * Math.sin(fa), el[1] + 7 * Math.cos(fa)]); }
    out.push(hip);
    for (let s = 0; s < 2; s++) { const q = p + s * Math.PI, th = 0.5 * Math.sin(q), shk = th - Math.max(0, Math.sin(q - 0.9)); const kn = [hip[0] + 9 * Math.sin(th), hip[1] + 9 * Math.cos(th)]; out.push(kn, [kn[0] + 9 * Math.sin(shk), kn[1] + 9 * Math.cos(shk)]); }
    return out;
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw = (t) => {
    g.fillStyle = K; g.fillRect(0, 0, 34, 34); g.fillStyle = '#f2f2ea';
    for (const [x, y] of joints(still ? 1 : t / 180)) g.fillRect(Math.round(17 + x * 0.74), Math.round(20 + y * 0.74), 2, 2);
    if (!still) requestAnimationFrame(draw);
  };
  draw(0);
}

// The board: two big numbers made of dots, like a stadium scoreboard. People in black, machines in red.
export function number(canvas, text, colour) {
  const cols = text.length * 6 - 1, rows = 7, cell = 12, dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = cols * cell * dpr; canvas.height = rows * cell * dpr; canvas.style.aspectRatio = cols + ' / ' + rows;
  const g = canvas.getContext('2d'); g.scale(dpr, dpr);
  const lit = new Set(); eachDot(text, (x, y) => lit.add(x + ',' + y));
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const on = lit.has(x + ',' + y);
    g.globalAlpha = on ? 1 : 0.1; g.fillStyle = on ? colour : K;
    g.beginPath(); g.arc(x * cell + cell / 2, y * cell + cell / 2, cell * (on ? 0.46 : 0.3), 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}
export function duel(el, people, machine) {
  el.innerHTML = '<div><canvas></canvas><span>people</span></div><div class="m"><canvas></canvas><span>best machine</span></div>';
  const [a, b] = el.querySelectorAll('canvas');
  const none = people === null || people === undefined;
  number(a, none ? '  ' : pct(people).padStart(2, ' '), K); number(b, none ? '  ' : pct(machine).padStart(2, ' '), R);
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', people === null || people === undefined ? 'No one has played yet' : `People pass ${pct(people)} percent. The best machine passes ${pct(machine)} percent.`);
}

export function chrome(current) {
  const top = document.querySelector('.top');
  top.innerHTML = '<a class="mark" href="/" aria-label="Insert Human, home"><canvas aria-hidden="true"></canvas><span>Insert Human</span></a><nav>' +
    [['/games/', 'Games'], ['/machines/', 'Machines'], ['/make/', 'Make'], ['/chain/', 'Chain'], ['/unsolved/', 'Limits']]
      .map(([h, t]) => `<a href="${h}"${h === current ? ' aria-current="page"' : ''}>${t}</a>`).join('') + '</nav>';
  walker(top.querySelector('canvas'));
}
