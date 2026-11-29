// Void Runner Flight - deterministic per-segment seed (Phase 2, doc 8.2/8.3).
// The whole world is a pure function of one master seed: segment k is always
// generated from segmentSeed(master, k). These are 32-bit, order-stable, and
// distinct for distinct (master, k) pairs over the range the game uses, so a
// replayed run reproduces a byte-identical world (doc 8.3).
export function segmentSeed(master, index) {
  let h = (master >>> 0) ^ Math.imul(index | 0, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x27d4eb2f);
  return (h ^ (h >>> 15)) >>> 0;
}