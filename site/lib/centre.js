// Centre. The second reference machine: when tapping is allowed, it taps the middle of the
// screen. A game that this passes often has put its answer in a predictable place.
export default {
  reset() { return { done: false }; },
  act(px, t, m) {
    if (m.done || px[0] !== 4) return null;
    m.done = true;
    return { x: 64, y: 64 };
  },
};
