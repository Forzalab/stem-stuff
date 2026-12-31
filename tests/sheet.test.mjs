// Cluck's step badges (steps.mjs) and the phone sheet's drag maths (sheet.mjs)
import { test } from "node:test";
import assert from "node:assert/strict";
import { renumberSteps } from "../client/pure_logic_modules/steps.mjs";
import { bodySwipe, radiusAt, dimAt, progress, clampPos, sheetLift, sheetPin, sheetTop, snapV1, firstStopTop, moreState } from "../client/pure_logic_modules/sheet.mjs";

test("steps the model numbered '1.' each time still count 1, 2, 3", () => {
  const t = "1. The net force points toward the center — a = v^2/r\n$$F = ma$$\n1. Solve for the seat force — N - mg\n1. State the answer";
  assert.deepEqual(renumberSteps(t).split("\n").filter(l => /^\d\./.test(l)).map(l => l[0]), ["1", "2", "3"]);
  assert.ok(renumberSteps(t).includes("$$F = ma$$"), "other lines are untouched");
});
test("steps keep their title text and a ')' numbering; a '---' rule restarts the count", () => {
  assert.equal(renumberSteps("3) Find x — now\n3) Find y"), "1. Find x — now\n2. Find y");
  assert.equal(renumberSteps("1. A\n1. B\n---\n1. C"), "1. A\n2. B\n---\n1. C");
  assert.equal(renumberSteps("no steps here\n- a list\n2018. not a step"), "no steps here\n- a list\n2018. not a step");
});
test("progress, radius and dim run from the dock (0) to full screen (1)", () => {
  assert.equal(progress(240, 240), 0); assert.equal(progress(0, 240), 1); assert.equal(progress(120, 240), 0.5);
  assert.equal(progress(400, 240), 0, "sliding down past the dock changes nothing");
  assert.equal(radiusAt(240, 240, 30), 30); assert.equal(radiusAt(0, 240, 30), 0); assert.equal(radiusAt(120, 240, 30), 15);
  assert.equal(radiusAt(360, 240, 30), 30, "sliding down keeps the round corners");
  assert.equal(dimAt(240, 240, 800), 0.8); assert.equal(dimAt(0, 240, 800), 0.96); assert.equal(dimAt(120, 240, 800), 0.88);
  assert.equal(dimAt(800, 240, 800), 0, "gone: no dim"); assert.ok(dimAt(520, 240, 800) < 0.8 && dimAt(520, 240, 800) > 0, "fades as it slides down");
  assert.equal(clampPos(-5, 800), 0); assert.equal(clampPos(900, 800), 800);
});
test("v1 claude: from full one drag past the dock + 64 closes, and a fast down fling from full closes past the dock", () => {
  const P = 240, H = 800;
  assert.equal(snapV1(300, P, H), P, "slow release between the dock and dock + 64 returns to the dock");
  assert.equal(snapV1(320, P, H, 0, true), H, "from full: one drag past dock + 64 closes");
  assert.equal(snapV1(300, P, H, 900, true), H, "from full: a 400+ down fling past the dock closes");
  assert.equal(snapV1(240, P, H, 900, true), P, "a fling at the dock does not close");
  assert.equal(snapV1(200, P, H, -900), 0, "an up fling still goes full");
});
test("panel shape: full leaves a gap and keeps round corners; between dock and full content stays pinned, below the dock it translates", () => {
  const P = 240, G = 10, H = 800;
  assert.equal(sheetTop(0, P, G), G, "full leaves the gap above the sheet");
  assert.equal(sheetTop(P, P, G), P, "dock top unchanged");
  assert.equal(sheetTop(P + 80, P, G), P + 80, "below the dock the top edge follows the drag");
  assert.equal(sheetTop(0, P), 0, "gap defaults to 0 for old callers");
  for (const x of [P * 0.2, P * 0.5, P * 0.8]) {
    assert.equal(sheetLift(x, P, G) - sheetPin(x, P, G), 0, "net content shift is 0 between full and dock at " + x);
  }
  assert.equal(sheetLift(P + 80, P, G) - sheetPin(P + 80, P, G), 80, "below the dock the whole sheet translates with the drag");
  assert.equal(radiusAt(0, P, 30, 20), 20, "full keeps a rounded corner");
  assert.equal(radiusAt(P / 2, P, 30, 20), 25, "radius interpolates from full 20 to dock 30");
  assert.equal(radiusAt(P, P, 30, 20), 30, "dock radius stays 30");
  assert.equal(radiusAt(0, P, 30), 0, "the 3-arg default stays square at full");
});
test("body swipe: a down swipe at full scrolls the body to 0 first, then lowers the sheet in the same gesture; an up swipe from the dock rises then scrolls", () => {
  const P = 240, H = 800;
  let s = bodySwipe(0, 0, 200, H);
  assert.deepEqual(s, { pos: 200, scroll: 0, fullBody: false }, "fresh down swipe from full at scrollTop 0 lowers the sheet at once");
  s = bodySwipe(0, 60, 30, H);
  assert.deepEqual(s, { pos: 0, scroll: 30, fullBody: true }, "body scrolled: the sheet stays at full while the body scrolls first");
  s = bodySwipe(0, 60, 200, H);
  assert.deepEqual(s, { pos: 140, scroll: 0, fullBody: false }, "same gesture: once the body hits 0 the remaining 140px lowers the sheet");
  s = bodySwipe(0, 60, -20, H);
  assert.deepEqual(s, { pos: 0, scroll: 80, fullBody: true }, "reversing upward scrolls the body back down past its start");
  s = bodySwipe(P, 0, -P - 60, H);
  assert.deepEqual(s, { pos: 0, scroll: 60, fullBody: true }, "up swipe from the dock rises to full then scrolls the body");
  s = bodySwipe(P, 0, -100, H);
  assert.deepEqual(s, { pos: P - 100, scroll: 0, fullBody: false }, "up swipe from the dock below full only moves the sheet");
  s = bodySwipe(0, 0, -40, H);
  assert.deepEqual(s, { pos: 0, scroll: 40, fullBody: true }, "up swipe at full scrolls the body");
});
test("first stop stays below a visible MC tile, unchanged when none is below the dock, and never leaves the sheet under 40% of the viewport", () => {
  assert.equal(firstStopTop(180, 400, 844), 408, "top moves below the last visible tile + 8px");
  assert.equal(firstStopTop(180, 300, 844), 308, "even a tile bottom just below the dock lifts the stop");
  assert.equal(firstStopTop(180, 160, 844), 180, "short question: tile above the dock leaves the dock unchanged");
  assert.equal(firstStopTop(180, null, 844), 180, "no visible tiles: dock unchanged");
  assert.equal(firstStopTop(180, 600, 844), 506, "MINH (round(844 * .40) = 338) caps the top at 506");
  assert.equal(firstStopTop(200, 500, 800), 480, "h=800: MINH = 320, cap = 480");
  const p = firstStopTop(180, 400, 844);
  assert.equal(snapV1(p, p, 844, 0), p, "the lifted first stop is still snapV1's dock");
  assert.equal(snapV1(p - 50, p, 844, -600), 0, "dragging up from it still snaps to full");
  assert.equal(snapV1(Math.round(p * 0.75), p, 844, 0, true), p, "dragging back down from full lands on it");
});
test("moreState: the N lines hint and the two fades come from one frame's geometry (TQ-C304BD)", () => {
  const at = o => moreState({ head: 100, foot: 800, padTop: 4, padBottom: 100, first: 104, last: 700, band: 40, line: 24, ...o });
  assert.deepEqual(at({}), { below: false, above: false, qtop: false, text: "" }, "all of it is seen");
  assert.equal(at({ last: 708 }).below, false); assert.equal(at({ last: 709 }).text, "1 line");
  assert.equal(at({ last: 1012 }).text, "13 lines"); assert.equal(at({ last: 1012, foot: 900 }).text, "9 lines", "the box grows: it counts down");
  assert.deepEqual(at({ last: 1012, line: 0 }), { below: true, above: false, qtop: false, text: "" }, "the desktop disc has no number");
  assert.equal(at({ last: undefined }).below, false, "no ask bar: no hint");
  assert.equal(at({ first: 95 }).above, true); assert.equal(at({ first: 300 }).above, false);
  assert.equal(at({ held: [110, 130] }).qtop, true); assert.equal(at({ held: [141, 160] }).qtop, false); assert.equal(at({ held: [60, 99] }).qtop, false);
});
