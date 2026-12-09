/* sheet.mjs: the pure parts of Cluck's phone sheet (app.js clEl). Ported from the chat-redesign unified-v4 mock (frame.js).
   pos = the sheet's top edge in px: 0 = full screen, peek = the docked top (app.js clTop), h = gone (slid off the bottom). */
export const clampPos = (pos, h) => Math.min(h, Math.max(0, pos));
/* 0 at the docked top, 1 at full screen: radius and dim follow it (round -> square) */
export const progress = (pos, peek) => peek > 0 ? Math.min(1, Math.max(0, 1 - pos / peek)) : 1;
export const radiusAt = (pos, peek, r0) => +(r0 * (1 - progress(pos, peek))).toFixed(2);
/* the dim: 80% at the dock, ramping to 96% at full; sliding down past the dock it fades out with the sheet (h = the window's height). A hard dim, never a blur. */
export function dimAt(pos, peek, h, base = 0.8, hard = 0.96) {
  if (pos > peek) return +(base * Math.max(0, 1 - (pos - peek) / Math.max(1, h - peek))).toFixed(3);
  return +(base + (hard - base) * progress(pos, peek)).toFixed(3);
}
/* release: v = px/s (+ = down). A fling (400 px/s+) goes one snap point its way; slower = the nearest. 64px down from the dock closes. */
/* fromFull: the drag began on a full-screen sheet; it comes back to the dock, a second drag from there closes (never full -> gone in one swipe) */
export function snapTo(pos, peek, h, v = 0, fromFull = false) {
  const to = snap1(pos, peek, h, v);
  return fromFull && to === h ? peek : to;
}
function snap1(pos, peek, h, v) {
  if (v < -400) return pos > peek ? peek : 0;
  if (v > 400) return pos < peek ? peek : pos > peek + 24 ? h : peek;
  return pos > peek + 64 ? h : pos < peek / 2 ? 0 : peek;
}
/* v1 "claude": snap1 with no fromFull hold-back (a full-screen drag past the dock + 64 closes), and a >400 down fling
   from full closes as soon as it is past the dock. */
export function snapV1(pos, peek, h, v = 0, fromFull = false) {
  if (fromFull && v > 400 && pos > peek) return h;
  return snap1(pos, peek, h, v);
}
/* v2 "guard": v1, but from full only a >1200 fling may go; every slower full-screen release lands at the dock. */
export function snapV2(pos, peek, h, v = 0, fromFull = false) {
  const to = snapV1(pos, peek, h, v, fromFull);
  return fromFull && to === h && v <= 1200 ? peek : to;
}
/* v3 "project": iOS decay projection: the release velocity carries the top to pos + v * r/(1-r)/1000 (r = .998).
   Closing still needs the projected top past the dock + 64. */
export function snapV3(pos, peek, h, v = 0) {
  const projected = pos + v * 0.499;
  if (projected > peek + 64) return h;
  return projected < peek / 2 ? 0 : peek;
}
/* v4 "band": how far the top edge gives when dragged x px past full, d = the window height, c = stiffness.
   Grows from 0, approaches d, and the first px nearly follow the finger. */
export const rubber = (x, d, c = 0.55) => x <= 0 ? 0 : -(1 - 1 / (x * c / d + 1)) * d;
/* v5 "glance": the mini detent's top: only the head bar (+ pad) shows above the bottom edge. */
export const miniTop = (h, barBottom, pad = 8) => h - (barBottom + pad);
const nearest = (x, ds) => ds.reduce((a, b) => Math.abs(b - x) < Math.abs(a - x) ? b : a);
/* v5 release: a >400 fling walks one detent from the one the drag began on (start); a slower release takes the
   nearest detent, and from mini 40 px down closes. */
export function glanceSnap(pos, peek, h, mini, v = 0, start = pos) {
  const detents = [0, peek, mini], from = nearest(start, detents);
  if (Math.abs(v) > 400) {
    const i = detents.indexOf(from) + (v > 0 ? 1 : -1);
    return i < 0 ? 0 : i >= detents.length ? h : detents[i];
  }
  if (from === mini && pos > mini + 40) return h;
  return nearest(pos, detents);
}
/* v5 grab tap: mini -> the dock, dock <-> full as today. */
export const glanceTap = (pos, peek) => pos > peek ? peek : pos === 0 ? peek : 0;
