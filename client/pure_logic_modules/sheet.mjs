/* sheet.mjs: the pure parts of Cluck's phone sheet (app.js clEl). Ported from the chat-redesign unified-v4 mock (frame.js).
   pos = the sheet's top edge in px: 0 = full screen, peek = the docked top (app.js clTop), h = gone (slid off the bottom). */
export const clampPos = (pos, h) => Math.min(h, Math.max(0, pos));
/* 0 at the docked top, 1 at full screen: radius and dim follow it (round -> square) */
export const progress = (pos, peek) => peek > 0 ? Math.min(1, Math.max(0, 1 - pos / peek)) : 1;
/* rFull = the radius at full (default 0 keeps the old callers: round at the dock, square at full) */
export const radiusAt = (pos, peek, r0, rFull = 0) => +(rFull + (r0 - rFull) * (1 - progress(pos, peek))).toFixed(2);
/* the dim: 80% at the dock, ramping to 96% at full; sliding down past the dock it fades out with the sheet (h = the window's height). A hard dim, never a blur. */
export function dimAt(pos, peek, h, base = 0.8, hard = 0.96) {
  if (pos > peek) return +(base * Math.max(0, 1 - (pos - peek) / Math.max(1, h - peek))).toFixed(3);
  return +(base + (hard - base) * progress(pos, peek)).toFixed(3);
}
/* Panel shape (TQ-3DF127): between full (pos 0) and the dock (pos peek) the top edge rises
   from gap to peek while height grows; below the dock the whole sheet translates down. */
export const sheetTop = (pos, peek, gap = 0) => peek > 0 && pos <= peek ? gap + (peek - gap) * (pos / peek) : (pos > peek ? pos : gap);
export const sheetLift = (pos, peek, gap = 0) => sheetTop(pos, peek, gap) - gap;
/* how far the pinned content (body + ask bar) counter-translates: equal to the lift up to the dock,
   so counter-moved content has a net shift of 0 between full and dock and pos - peek below the dock
   (the ask bar always; the body only when it does not ride with the header: cluck.js rides()). */
export const sheetPin = (pos, peek, gap = 0) => Math.min(sheetLift(pos, peek, gap), Math.max(0, peek - gap));
/* body-started two-phase swipe, both ways. start = sheet pos at touchstart (0 = full), scroll0 = body
   scrollTop at touchstart, dy = finger travel from start (+ = down), h = viewport height. At full a down
   swipe first scrolls the body back to 0 then lowers the sheet; an up swipe from the dock rises to full
   then scrolls the body. fullBody = sheet at full and the body owns the gesture (release stays full). */
export function bodySwipe(start, scroll0, dy, h) {
  const raw = start + dy;
  if (start === 0) {
    if (raw <= scroll0) return { pos: 0, scroll: scroll0 - raw, fullBody: true };
    return { pos: clampPos(raw - scroll0, h), scroll: 0, fullBody: false };
  }
  if (raw < 0) return { pos: 0, scroll: scroll0 - raw, fullBody: true };
  return { pos: clampPos(raw, h), scroll: scroll0, fullBody: false };
}
/* release: v = px/s (+ = down). A fling (400 px/s+) goes one snap point its way; slower = the nearest. 64px down from the dock closes. */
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
/* TQ-F499CA: the phone first stop is the lower of the dock or last fully visible MC tile bottom + 8px,
   but MINH = round(40% of the viewport) stays for the sheet. tileBottom = null when no tile was visible. */
export const firstStopTop = (dock, tileBottom, h) => {
  const minH = Math.round(h * 0.4);
  if (tileBottom == null) return Math.round(dock);
  return Math.round(Math.min(Math.max(dock, Math.ceil(tileBottom + 8)), h - minH));
};
/* the "N lines" hint and the list's two fades, from one frame's geometry (screen px; TQ-C304BD). The reading box runs from `head` (the header's bottom edge) to
   `foot` - padBottom (the room above the ask bar). first / last: the top and the bottom of what is drawn in the list (last undefined: no ask bar, no hint).
   held: [top, bottom] of the line kept under the header, never faded there. line: the height of a text line, 0 = no number.
   below = more than 8px of the list stands under the reading box; the number is that depth in lines; above = the same at the header. */
export function moreState({ head, foot, padTop = 0, padBottom = 0, first, last, held, band = 0, line = 0 }) {
  const hidden = last === undefined ? 0 : last - (foot - padBottom), below = hidden > 8, n = below && line ? Math.max(1, Math.round(hidden / line)) : 0;
  return { below, above: first !== undefined && head + padTop - first > 8, qtop: !!held && held[1] > head && held[0] < head + band, text: n ? `${n} line${n > 1 ? "s" : ""}` : "" };
}
