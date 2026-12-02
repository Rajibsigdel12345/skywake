// I114: pure time-attack helpers (no three.js, no DOM). The 60 s score chase ends on
// TIME UP or ship death, whichever comes first; best is tracked separately from the
// campaign best (see design/scope-check-I114.md).
export function taRemaining(elapsed, duration) {
  const e = Number(elapsed), d = Number(duration);
  if (!Number.isFinite(e) || !Number.isFinite(d)) return 0;
  return Math.max(d - e, 0);
}
export function taIsOver(elapsed, duration) {
  const e = Number(elapsed), d = Number(duration);
  if (!Number.isFinite(e) || !Number.isFinite(d)) return false;
  return e >= d;
}
export function taUrgent(remaining, warn) {
  const r = Number(remaining), w = Number(warn);
  if (!Number.isFinite(r) || !Number.isFinite(w)) return false;
  return r <= w;
}
export function taFormat(remaining) {
  const r = Number(remaining);
  if (!Number.isFinite(r) || r < 0) return "0.0";
  return r.toFixed(1);
}
export function taBestRecord(prev, score) {
  const p = Number(prev) || 0, s = Number(score) || 0;
  if (s > p) return { best: s, record: true };
  return { best: p, record: false };
}