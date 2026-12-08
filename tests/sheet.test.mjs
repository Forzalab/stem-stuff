// Cluck's step badges (steps.mjs) and the phone sheet's drag maths (sheet.mjs)
import { test } from "node:test";
import assert from "node:assert/strict";
import { renumberSteps } from "../client/pure_logic_modules/steps.mjs";
import { snapTo, radiusAt, dimAt, progress, clampPos, snapV1, snapV2, snapV3, rubber, miniTop, glanceSnap, glanceTap } from "../client/pure_logic_modules/sheet.mjs";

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
test("release snaps: nearest point slow, one point on a fling, close after 64px down from the dock", () => {
  const P = 240, H = 800;
  assert.equal(snapTo(100, P, H), 0); assert.equal(snapTo(150, P, H), P); assert.equal(snapTo(250, P, H), P);
  assert.equal(snapTo(310, P, H), H, "64px+ below the dock closes");
  assert.equal(snapTo(200, P, H, -900), 0, "fling up from the dock goes full"); assert.equal(snapTo(300, P, H, -900), P);
  assert.equal(snapTo(30, P, H, 900), P, "fling down from full returns to the dock, not closed");
  assert.equal(snapTo(320, P, H, 0, true), P, "a drag that began on the full sheet never closes in one go");
  assert.equal(snapTo(320, P, H, 0, false), H);
  assert.equal(snapTo(P, P, H, 900), P); assert.equal(snapTo(P + 40, P, H, 900), H);
});
test("v1 claude: from full one drag past the dock + 64 closes, and a fast down fling from full closes past the dock", () => {
  const P = 240, H = 800;
  assert.equal(snapV1(300, P, H), P, "slow release between the dock and dock + 64 returns to the dock");
  assert.equal(snapV1(320, P, H, 0, true), H, "from full: one drag past dock + 64 closes");
  assert.equal(snapV1(300, P, H, 900, true), H, "from full: a 400+ down fling past the dock closes");
  assert.equal(snapV1(240, P, H, 900, true), P, "a fling at the dock does not close");
  assert.equal(snapV1(200, P, H, -900), 0, "an up fling still goes full");
});
test("v2 guard: from full only a >1200 fling goes, every slower full-screen release lands at the dock", () => {
  const P = 240, H = 800;
  assert.equal(snapV2(320, P, H, 0, true), P, "a slow drag from full stops at the dock");
  assert.equal(snapV2(320, P, H, 900, true), P, "a 900 down fling from full still stops at the dock");
  assert.equal(snapV2(320, P, H, 1200, true), P, "exactly 1200 is not over the guard");
  assert.equal(snapV2(320, P, H, 1300, true), H, "a 1300 down fling from full closes");
  assert.equal(snapV2(320, P, H, 900, false), H, "from the dock the same fling still closes");
});
test("v3 project: velocity projects the top; an up fling at the dock picks full and closing needs dock + 64", () => {
  const P = 240, H = 800;
  assert.equal(snapV3(240, P, H, -900), 0, "an up fling at the dock projects to full");
  assert.equal(snapV3(240, P, H, 0), P, "a slow release at the dock stays");
  assert.equal(snapV3(300, P, H, 0), P, "just past the dock projects back to the dock");
  assert.equal(snapV3(305, P, H, 100), H, "projected past dock + 64 closes");
  assert.equal(snapV3(100, P, H, -400), 0, "an up projection lands full");
});
test("v4 band: the top edge stretches with resistance while dragging, and release snaps like v1", () => {
  assert.equal(rubber(0, 800), 0, "no overscroll at the top");
  const r = rubber(100, 800);
  assert.ok(r < 0 && r > -100, "100px past full shows less than 100px of stretch");
  assert.ok(rubber(400, 800) < rubber(100, 800), "more drag, more stretch");
  assert.ok(rubber(100, 800, 1.1) < rubber(100, 800), "more stiffness, more stretch");
  assert.equal(snapV1(0, 240, 800, 0, false), 0, "a stretched release still lands full");
});
test("v5 glance: three detents; a fling walks one step, a slow release takes the nearest, mini closes at 40px", () => {
  const P = 240, H = 800, M = miniTop(H, 60);
  assert.equal(M, 732, "mini leaves the 60px bar + 8px above the bottom edge");
  assert.equal(glanceSnap(0, P, H, M, 900, 0), P, "a down fling from full walks to the dock");
  assert.equal(glanceSnap(P, P, H, M, 900, P), M, "a down fling from the dock walks to mini");
  assert.equal(glanceSnap(M, P, H, M, 900, M), H, "a down fling from mini goes");
  assert.equal(glanceSnap(M, P, H, M, -900, M), P, "an up fling from mini walks back to the dock");
  assert.equal(glanceSnap(100, P, H, M, 0, 0), 0, "a slow release near full stays full");
  assert.equal(glanceSnap(M + 20, P, H, M, 0, M), M, "less than 40px down stays mini");
  assert.equal(glanceSnap(M + 50, P, H, M, 0, M), H, "from mini, 40px down closes");
  assert.equal(glanceTap(M, P), P, "a grab tap from mini goes to the dock");
});
