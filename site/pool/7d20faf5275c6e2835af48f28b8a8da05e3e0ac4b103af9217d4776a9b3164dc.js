// Blind. The reference machine: it knows only the custom that a yellow frame means
// "you may tap now", and then taps anywhere. Every game's pass rate by luck is measured with it.
export default {
  reset() { return { a: 1 }; },
  act(px, t, m) {
    if (px[0] !== 4) { for (let i = 0; i < 16384; i += 97) m.a = (Math.imul(m.a, 1103515245) + px[i] + 12345) | 0; return null; }
    if (t % 4) return null;
    m.a = (Math.imul(m.a, 1103515245) + 12345 + t) | 0; const x = (m.a >>> 9) % 128;
    m.a = (Math.imul(m.a, 1103515245) + 12345) | 0; const y = (m.a >>> 9) % 128;
    return { x, y };
  },
};
