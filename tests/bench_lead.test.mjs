// tools/benchmarks/bench_lead.mjs (JBEN1): lead-time arithmetic on a 3-session inline fixture.
// Fires are injected with known times, so only the rate arithmetic is asserted — no replay timers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseExport, parseOwners, analyzeSessions, analyzeExport, formatReport, DEFAULT_THRESHOLDS } from "../tools/benchmarks/bench_lead.mjs";

const fixture = { sessions: [
  { id: "owner1", events: [
    { k: "q_open", t: 0, code: "A", type: "mc" }, { k: "pick", t: 10, choice: "A", verdict: "wrong" }, { k: "cluck_open", t: 100, auto: false, tab: "ask" },
    { k: "q_open", t: 200, code: "A", type: "mc" }, { k: "pick", t: 210, choice: "B", verdict: "wrong" }, { k: "cluck_open", t: 260, auto: false, tab: "ask" }] },
  { id: "s2", events: [
    { k: "q_open", t: 0, code: "B", type: "mc" }, { k: "pick", t: 20, choice: "A", verdict: "correct" },
    { k: "q_open", t: 100, code: "B", type: "mc" }, { k: "pick", t: 110, choice: "A", verdict: "wrong" }, { k: "cluck_open", t: 120, auto: false, tab: "ask" },
    { k: "q_open", t: 300, code: "B", type: "mc" }, { k: "pick", t: 320, choice: "A", verdict: "correct" }, { k: "cluck_open", t: 340, tab: "ask" }] },
  { id: "s3", events: [
    { k: "q_open", t: 0, code: "C", type: "mc" }, { k: "pick", ms_since_open: 10000, choice: "A", verdict: "wrong" }, { k: "cluck_open", t: 70, auto: false, tab: "ask" }] }],
};
// every code has <4 pick steps in the fixture, so the device p75 falls back to 45 s (intent.js S2 fallback)
const fires = new Map([["owner1", [{ t: 70, item: 0, kind: "nudge", via: "S2" }, { t: 215, item: 1, kind: "help", via: "s2" }]], ["s2", [{ t: 15, item: 0, kind: "nudge", via: "S2" }]], ["s3", []]]);

test("lead arithmetic: N_ask stall gate, LEAD + median, TOO-EARLY, FALSE-FIRE, unknown auto, owner/student split", () => {
  const sessions = parseExport(fixture);
  assert.equal(sessions.length, 3);
  assert.equal(sessions[2].events[1].t, 10, "pick ms_since_open resolved against its q_open");
  const r = analyzeSessions(sessions, { owners: parseOwners("owner1 # the boss\n"), firesBySession: fires });
  // owner: stall 90 s (fire 70 → lead 30, not >45) and stall 50 s (fire 215 → lead 45 > 25 = too-early)
  assert.deepEqual({ s: r.owner.sessions, i: r.owner.items, n: r.owner.N_ask, led: r.owner.led, lead: r.owner.leadRate, med: r.owner.medianLeadSec, early: r.owner.tooEarlyRate, ff: r.owner.falseFireRate },
    { s: 1, i: 2, n: 2, led: 2, lead: 1, med: 37.5, early: 0.5, ff: null });
  // student: a 10 s stall is not an ask, the no-auto cluck neither (unknown=1, item excluded from FALSE-FIRE);
  // the one ask (s3, stall 60 s) had no fire; one clean correct item was fired on before the correct pick
  assert.deepEqual({ s: r.student.sessions, i: r.student.items, n: r.student.N_ask, led: r.student.led, lead: r.student.leadRate, med: r.student.medianLeadSec, early: r.student.tooEarlyRate, ff: r.student.falseFireRate, denom: r.student.falseFireDenom },
    { s: 2, i: 4, n: 1, led: 0, lead: 0, med: null, early: null, ff: 1, denom: 1 });
  assert.equal(r.unknownAuto, 1); assert.equal(r.NEAR, "n/a"); assert.equal(r.owner.NEAR, "n/a");
  assert.deepEqual(r.p75ByCode, { A: 45, B: 45, C: 45 });
});
test("lead: empty denominators are null (n/a), never NaN or a divide-by-zero rate", () => {
  const r = analyzeSessions(parseExport({ sessions: [{ id: "x", events: [{ k: "q_open", t: 0, code: "Z", type: "mc" }] }] }), { firesBySession: new Map() });
  assert.equal(r.student.N_ask, 0); assert.equal(r.student.leadRate, null); assert.equal(r.student.tooEarlyRate, null); assert.equal(r.student.falseFireRate, null);
});
test("lead report: NEAR n/a, no threshold by default, PASS/FAIL only when a threshold is set", () => {
  const r = analyzeSessions(parseExport(fixture), { owners: ["owner1"], firesBySession: fires });
  const rep = formatReport(r, DEFAULT_THRESHOLDS);
  assert.match(rep, /NEAR rate\s+n\/a\s+n\/a/); assert.match(rep, /unknown-auto.*: 1/); assert.match(rep, /no threshold/); assert.doesNotMatch(rep, /PASS|FAIL/);
  const th = { lead_min: 0.5, too_early_max: 0.4, false_fire_max: 0.5 };
  const rep2 = formatReport(r, th), line = p => rep2.split("\n").find(l => l.startsWith(p));
  assert.match(line("LEAD rate"), /1\.00 \(PASS\)/); assert.match(line("LEAD rate"), /0\.00 \(FAIL\)/);
  assert.match(line("TOO-EARLY rate"), /0\.50 \(FAIL\)/); assert.match(line("FALSE-FIRE rate"), /1\.00 \(FAIL\)/);
});
test("lead replay smoke: the real intent.js replay over the fixture runs and returns the same shape (no timers asserted)", () => {
  const r = analyzeExport(fixture, { owners: ["owner1"] });
  assert.equal(r.unknownAuto, 1); assert.equal(r.owner.sessions, 1); assert.equal(r.student.sessions, 2);
  for (const g of [r.owner, r.student]) for (const v of [g.leadRate, g.tooEarlyRate, g.falseFireRate]) assert.ok(v === null || (v >= 0 && v <= 1), `rate in range: ${v}`);
  assert.deepEqual(parseOwners('{"owners":["a","b"]}'), new Set(["a", "b"]));
});
