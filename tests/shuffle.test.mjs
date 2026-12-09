// shuffle.mjs: the seeded shuffle behind MC choices and the question order (docs/design/NAV.md)
import test from "node:test";
import assert from "node:assert/strict";
import { shuffled, family, qNew, qPick, qShow, qAnswer, qMigrate, qLoad, qSave, qKey, GAPS, FAR, NEAR, PULL, redoPick, listTree } from "../client/pure_logic_modules/shuffle.mjs";

const codes = Array.from({ length: 50 }, (_, i) => "CSCI26_Q" + i);

test("same seed, same order; a permutation of the input", () => {
  const a = shuffled(codes, "abc"), b = shuffled(codes, "abc");
  assert.deepEqual(a, b);
  assert.deepEqual([...a].sort(), [...codes].sort());
  assert.notDeepEqual(a, codes);
});
test("a new seed gives a new order", () => {
  assert.notDeepEqual(shuffled(codes, "abc"), shuffled(codes, "abd"));
});
test("locked choices keep their slot", () => {
  const ch = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d", lock: true }, { id: "e" }];
  for (const s of ["x", "y", "z", "seed:CSCI26_A2B"]) assert.equal(shuffled(ch, s)[3].id, "d");
});
test("MC order is unchanged from the old inline app.js shuffle (pinned)", () => {
  const ch = ["a", "b", "c", "d", "e"].map(id => ({ id }));
  assert.deepEqual(shuffled(ch, "stem:CSCI26_N2A").map(c => c.id).join(""), PIN);
});
const PIN = "bceda";   // computed with the pre-move app.js function

test("family = prefix + first suffix letter", () => {
  assert.equal(family("CSCI26_C2A"), "CSCI26_C");
  assert.equal(family("CALC1_T6B"), "CALC1_T");
});

/* ---------- the queue (docs/design/plans/QUEUE.md) ---------- */
const bank = (n, topics = "ABCDEFGH") => Array.from({ length: n }, (_, i) => `PHYS_${topics[i % topics.length]}${i}`);
/* play k slots: answer(code, slot, st) -> true (right) | false (wrong) | null (skip) | [first, ...retries]. Returns the codes played. */
function play(st, pool, k, answer = () => true, topicOf = family) {
  const out = [];
  for (let i = 0; i < k; i++) {
    const p = qPick(st, pool, topicOf);
    qShow(st, p.code);
    out.push(p);
    const a = answer(p.code, st.pos, st, p);
    for (const r of [a].flat()) if (r != null) qAnswer(st, p.code, r);
  }
  return out;
}
const slotsOf = (picks, code) => picks.map((p, i) => p.code === code ? i + 1 : 0).filter(Boolean);
function noRepeatWithin(picks, near) {
  for (let i = 0; i < picks.length; i++) for (let j = i + 1; j <= i + near && j < picks.length; j++)
    assert.notEqual(picks[i].code, picks[j].code, `repeat within ${near} at slots ${i + 1} and ${j + 1}`);
}

test("queue: gaps 3, then 8, then 20 other questions, and 20 again after that", () => {
  const pool = bank(40), st = qNew("g");
  let target = null;
  const picks = play(st, pool, 80, (c, slot) => { if (slot === 1) target = c; return c !== target; });
  const s = slotsOf(picks, target);
  assert.deepEqual(s.slice(0, 5), [1, 5, 14, 35, 56]);           // 3, 8, 20, 20 others in between
  assert.ok(picks.filter(p => p.code === target).slice(1).every(p => p.redeem), "every comeback carries redeem");
  assert.equal(picks[0].redeem, false);
  assert.deepEqual(GAPS, [3, 8, 20]);
});
test("queue: wrong first pick, then retry right, still comes back after 3 (only the first pick counts)", () => {
  const pool = bank(30), st = qNew("r");
  let target = null;
  const picks = play(st, pool, 12, (c, slot) => { if (slot === 1) { target = c; return [false, true]; } return true; });
  assert.equal(slotsOf(picks, target)[1], 5);
  assert.equal(picks[4].redeem, true);
  assert.equal(st.seen[target].retryRight, 1, "the retry is logged");
  assert.equal(st.seen[target].right, 1, "the retry never counts as a right: only the comeback's first pick does");
  assert.equal(st.seen[target].miss, 1);
  // a right first pick then a stray second pick: nothing changes
  const s2 = qNew("r2"); qShow(s2, "PHYS_A0"); assert.equal(qAnswer(s2, "PHYS_A0", true), true); assert.equal(qAnswer(s2, "PHYS_A0", false), false);
  assert.equal(s2.seen.PHYS_A0.miss, 0); assert.equal(s2.seen.PHYS_A0.owe, false);
});
test("queue: two misses back to back never come back back to back (Tony Oct 19); each still waits at least 3", () => {
  const pool = bank(16), st = qNew("pair"), missed = [];
  const picks = play(st, pool, 14, (c, slot, s, p) => { if (slot <= 2) { missed.push(c); return false; } return true; });
  for (let i = 1; i < picks.length; i++) assert.ok(!(picks[i].redeem && picks[i - 1].redeem), `adjacent comebacks at slots ${i} and ${i + 1}`);
  const back = missed.map(c => slotsOf(picks, c)[1]);
  assert.ok(back.every(Boolean), "both come back");
  assert.ok(back[0] - 1 - 1 >= GAPS[0] && back[1] - 2 - 1 >= GAPS[0], `at least ${GAPS[0]} others: ${back}`);
  assert.ok(Math.abs(back[1] - back[0]) >= 2, `spread: ${back}`);
});
test("queue: only redos left -> they come in due order, back to back", () => {
  const pool = bank(16), st = qNew("onlyredo");
  /* every question shown: three misses at slots 1-3 (wait 14 < the cap 15, so a hold could apply; due 16, 17, 18), then 13 rights
     at slots 7-19 resting (capped at 15: due 23 and later), so at slot 20 nothing but the redos is ready */
  const owed = pool.slice(0, 3);
  pool.forEach((c, i) => { const o = i < 3; st.seen[c] = { n: 1, right: o ? 0 : 1, miss: o ? 1 : 0, last: o ? i + 1 : i + 4, wait: o ? 14 : 30, gapIdx: o ? 1 : 0, owe: o, first: o ? "wrong" : "right", redeem: false, retry: 0 }; });
  st.pos = 19;
  const picks = play(st, pool, 3, () => true);
  assert.deepEqual(picks.map(p => p.code), owed, "due order");
  assert.ok(picks.every(p => p.redeem));
});
test("queue: a 5-question bank caps each gap at n - 1 and never repeats within 3", () => {
  const pool = bank(5), st = qNew("five");
  let target = null;
  const picks = play(st, pool, 40, (c, slot) => { if (slot === 1) target = c; return c !== target; });
  noRepeatWithin(picks, 3);
  const s = slotsOf(picks, target), gaps = s.slice(1).map((x, i) => x - s[i] - 1);
  assert.ok(gaps.length >= 6, "the miss keeps coming back");
  assert.ok(gaps.every(g => g >= 3 && g <= 4), `gaps capped at n-1 = 4: ${gaps}`);
  for (const c of pool) assert.ok(picks.some(p => p.code === c), c + " never played");
});
test("queue: tiny banks (1, 2, 3 questions) always give a pick", () => {
  for (const n of [1, 2, 3]) {
    const pool = bank(n), st = qNew("t" + n), picks = play(st, pool, 12, () => false);
    assert.equal(picks.length, 12);
    noRepeatWithin(picks, Math.min(NEAR, n - 1));
  }
  assert.equal(qPick(qNew(), []), null);
});
test("queue: a single-topic bank plays every question once before any repeat (all right)", () => {
  const pool = bank(12, "A"), st = qNew("one");
  const picks = play(st, pool, 12, () => true);
  assert.deepEqual(picks.map(p => p.code).sort(), [...pool].sort());
});
test("queue: all-right streak = one full pass, no duplicates, then the oldest rights first", () => {
  const pool = bank(24), st = qNew("allright");
  const picks = play(st, pool, 30, () => true);
  assert.deepEqual(picks.slice(0, 24).map(p => p.code).sort(), [...pool].sort(), "no question lost or duplicated in a pass");
  assert.ok(picks.every(p => !p.redeem));
  noRepeatWithin(picks, 3);
});
test("queue: all-wrong streak = misses come back on their gaps, fresh questions still get through, no repeat within 3", () => {
  const pool = bank(24), st = qNew("allwrong");
  const picks = play(st, pool, 60, () => false);
  noRepeatWithin(picks, 3);
  assert.ok(new Set(picks.map(p => p.code)).size >= 8, "fresh questions keep coming");
  assert.equal(picks[4].code, picks[0].code, "the first miss is back after 3 others");
  assert.ok(picks.slice(4).some(p => p.redeem));
});
test("queue: every 4th slot pulls the least-seen topic", () => {
  // topic A: seen 3 times each, all right, long ago (ready, but low score); topic B: fresh (high score). Slots 1-3 go to B, slot 4 to A.
  const pool = [...bank(4, "A"), ...bank(8, "B")].map((c, i) => c.replace(/\d+$/, String(i)));
  const st = qNew("pull");
  for (const c of pool.filter(c => c.includes("_A"))) st.seen[c] = { n: 0, right: 6, miss: 0, last: null, wait: null, gapIdx: 0, owe: false, first: null, redeem: false, retry: 0 };
  for (const c of pool.filter(c => c.includes("_B"))) st.seen[c] = { n: 1, right: 0, miss: 0, last: -100, wait: 30, gapIdx: 0, owe: false, first: "right", redeem: false, retry: 0 };
  const picks = play(st, pool, 8, () => true);
  assert.deepEqual(picks.map(p => p.why).slice(0, 4), ["score", "score", "score", "topic"]);
  assert.ok(picks.slice(0, 3).every(p => p.code.includes("_B")), "the score alone picks B");
  assert.ok(picks[3].code.includes("_A"), "slot 4 pulls the least-seen topic A");
  assert.equal(picks[7].why, "topic");
  assert.equal(st.pos % PULL, 0);
});
test("queue: topic from the bank (topic/parent) beats the code fallback", () => {
  const pool = bank(8), topic = c => (+c.slice(6) < 4 ? "kinematics" : "energy"), st = qNew("tp");
  const picks = play(st, pool, 8, () => true, topic);
  const t = picks.map(p => topic(p.code));
  for (let k = 2; k <= 8; k += 2) assert.equal(t.slice(0, k).filter(x => x === "energy").length, k / 2, "the least-seen topic keeps them level: " + t);
});
test("queue: per-bank isolation (own key, own state)", () => {
  const mem = new Map(), store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const a = qNew("a"), b = qNew("b");
  play(a, bank(10), 5, () => false);
  qSave("BANK_P2X", a, store); qSave("BANK_PSY6", b, store);
  assert.equal(qKey("BANK_P2X"), "stem-q-BANK_P2X");
  assert.equal(qLoad("BANK_PSY6", store).pos, 0);
  assert.equal(qLoad("BANK_P2X", store).pos, 5);
  assert.equal(qLoad("BANK_NOPE", store), null);
  mem.set("stem-q-BANK_X", "{broken"); assert.equal(qLoad("BANK_X", store), null);
});
test("queue: deterministic (same state, same picks) and the salt changes the tie order", () => {
  const pool = bank(30), ans = (c, slot) => slot % 3 !== 0;
  const x = play(qNew("same"), pool, 40, ans).map(p => p.code), y = play(qNew("same"), pool, 40, ans).map(p => p.code);
  assert.deepEqual(x, y);
  assert.notDeepEqual(play(qNew("other"), pool, 40, ans).map(p => p.code), x);
});
test("queue: resume = a JSON round trip mid-walk picks the same next questions", () => {
  const pool = bank(20), ans = (c, slot) => slot % 4 !== 1, st = qNew("res");
  play(st, pool, 9, ans);
  const copy = JSON.parse(JSON.stringify(st));
  assert.deepEqual(play(copy, pool, 15, ans).map(p => p.code), play(st, pool, 15, ans).map(p => p.code));
});
test("queue: migration keeps saved progress (rights rest, misses owe a Redeem after a warm-up)", () => {
  const pool = bank(12), st = qMigrate(qNew("mig"), pool, c => ({ PHYS_A0: { x: 0, done: "correct" }, PHYS_B1: { x: 1, done: "correct" }, PHYS_C2: { x: 2, done: "out" }, PHYS_D3: { x: 0, done: "open" } })[c] || null);
  assert.deepEqual(Object.keys(st.seen).sort(), ["PHYS_A0", "PHYS_B1", "PHYS_C2"]);
  const picks = play(st, pool, 12, () => true);
  assert.ok(!picks.slice(0, 3).some(p => ["PHYS_B1", "PHYS_C2"].includes(p.code)), "a warm-up first");
  assert.deepEqual([slotsOf(picks, "PHYS_B1")[0], slotsOf(picks, "PHYS_C2")[0]], [4, 8], "then the old misses, one per 4 slots, not back to back");
  assert.ok(picks[3].redeem && picks[7].redeem && picks[3].again, "as Redeems, graded fresh");
  assert.ok(!picks.some(p => p.code === "PHYS_A0"), "an old right rests far back");
});
test("queue: migration staggers many old misses (Fable fix 3)", () => {
  const pool = bank(40), st = qMigrate(qNew("stag"), pool, c => +c.slice(6) < 7 ? { x: 1, done: "out" } : null);
  const picks = play(st, pool, 30, () => true), back = picks.map((p, i) => p.redeem ? i + 1 : 0).filter(Boolean);
  assert.deepEqual(back, [4, 8, 12, 16, 20, 24, 28]);
});
test("queue: a 5-question bank answered all right: the 6th showing is a fresh round, never a closed card (Fable fix 1)", () => {
  const pool = bank(5), st = qNew("again"), picks = play(st, pool, 6, () => true);
  assert.ok(picks.slice(0, 5).every(p => !p.again), "the first pass is fresh");
  assert.equal(picks[5].again, true, "the 6th showing is a re-showing (nav.js grades it in a fresh round)");
  assert.equal(picks[5].redeem, false, "but owes nothing: no Redeem");
});
test("queue: a guess in under 2 s is logged, never weighted (Fable fix 4)", () => {
  const st = qNew("spam"); qShow(st, "PHYS_A0");
  assert.equal(qAnswer(st, "PHYS_A0", false, { spam: true }), false);
  const s = st.seen.PHYS_A0;
  assert.deepEqual([s.first, s.spam, s.miss, s.owe], ["spam", 1, 0, false]);
  assert.equal(qAnswer(st, "PHYS_A0", true), false, "a later pick in the same showing is a retry");
  assert.equal(s.right, 0);
});
test("queue: a fast RIGHT pick still counts, so a Redeem gets paid off (Fable #2 B0)", () => {
  const st = qNew("fastright"); qShow(st, "PHYS_A0");
  assert.equal(qAnswer(st, "PHYS_A0", false), true);                 // missed: owed
  assert.equal(st.seen.PHYS_A0.owe, true);
  st.seen.PHYS_A0.first = null; qShow(st, "PHYS_A0");                // it comes back (a Redeem showing)
  assert.equal(qAnswer(st, "PHYS_A0", true, { spam: true }), true);  // right in under 2 s
  const s = st.seen.PHYS_A0;
  assert.deepEqual([s.first, s.owe, s.right], ["right", false, 1]);
});
test("queue: a skipped showing (Next, no answer) comes back later, owing nothing", () => {
  const pool = bank(20), st = qNew("skip");
  let first = null;
  const picks = play(st, pool, 40, (c, slot) => { if (slot === 1) { first = c; return null; } return true; });
  const s = slotsOf(picks, first);
  assert.ok(s[1] >= 10, "at least 8 others in between, fresh questions first: " + s);
  assert.equal(picks[s[1] - 1].redeem, false);
});

test("glue: each snack right before its real, after any shuffle; a lost target leaves the snack in place", async () => {
  const { glue } = await import("../client/pure_logic_modules/shuffle.mjs");
  const before = { PHYS_S1: "PHYS_R3", PHYS_S2: "PHYS_R3", PHYS_S3: "PHYS_R1", PHYS_S9: "PHYS_GONE" };
  const order = ["PHYS_R3", "PHYS_S3", "PHYS_R1", "PHYS_S9", "PHYS_S1", "PHYS_R2", "PHYS_S2"];
  assert.deepEqual(glue(order, c => before[c] || null), ["PHYS_S1", "PHYS_S2", "PHYS_R3", "PHYS_S3", "PHYS_R1", "PHYS_S9", "PHYS_R2"]);
  assert.deepEqual(glue(["PHYS_R1", "PHYS_R2"], () => null), ["PHYS_R1", "PHYS_R2"]);
  const big = shuffled([...Array(30).keys()].map(i => i % 3 ? "PHYS_R" + i : "PHYS_S" + i), "x");
  const g = glue(big, c => c.startsWith("PHYS_S") ? "PHYS_R" + (+c.slice(6) + 1) : null);
  for (const [i, c] of g.entries()) if (c.startsWith("PHYS_S")) assert.equal(g[i + 1], "PHYS_R" + (+c.slice(6) + 1));
});

test("dead-easy (T28) P2: a fresh queue opens with 1-2 of them, then nothing; a returner (a real first) gets none", async () => {
  const { deadOpen, qNew, qShow } = await import("../client/pure_logic_modules/shuffle.mjs");
  const deads = ["PHYS_ZDA", "PHYS_ZDB", "PHYS_ZDC"], seen = new Set();
  for (const salt of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
    const st = qNew(salt), run = [];
    for (let i = 0; i < 4; i++) { const d = deadOpen(st, deads); if (!d) break; run.push(d); qShow(st, d); st.hist.push({ c: d }); }
    assert.deepEqual(run, deads.slice(0, run.length), "in file order");
    assert.ok(run.length === 1 || run.length === 2, salt + ": " + run);
    seen.add(run.length);
  }
  assert.deepEqual([...seen].sort(), [1, 2], "both lengths occur across salts");
  const back = qNew("a"); qShow(back, "PHYS_R1"); back.hist.push({ c: "PHYS_R1" });
  assert.equal(deadOpen(back, deads), null);
  assert.equal(deadOpen(qNew("a"), []), null, "a bank with none opens as before");
});

test("dead-easy (T28) P1: before SOME snacks, same answer every time for one snack and salt; each dead-easy once", async () => {
  const { deadLead, qNew, qShow, DEAD_LEAD } = await import("../client/pure_logic_modules/shuffle.mjs");
  const deads = ["PHYS_ZDA", "PHYS_ZDB"], st = qNew("s1");
  const hit = Array.from({ length: 200 }, (_, i) => deadLead(st, deads, "PHYS_S" + i) !== null);
  assert.deepEqual(hit, Array.from({ length: 200 }, (_, i) => deadLead(st, deads, "PHYS_S" + i) !== null), "deterministic");
  const k = hit.filter(Boolean).length;
  assert.ok(k > 200 * DEAD_LEAD / 100 - 40 && k < 200 * DEAD_LEAD / 100 + 40, "about " + DEAD_LEAD + "%, not every snack: " + k);
  const yes = "PHYS_S" + hit.indexOf(true);
  assert.equal(deadLead(st, deads, yes), "PHYS_ZDA");
  qShow(st, "PHYS_ZDA"); assert.equal(deadLead(st, deads, yes), "PHYS_ZDB");
  qShow(st, "PHYS_ZDB"); assert.equal(deadLead(st, deads, yes), null, "the pool is spent");
});

/* ramp (noob mode, DESIGN-v3 §2, Tony #25.6): the dead-easy opener, then tiers 1 -> 2 -> 3 behind a gate; a seen one comes back every REVIEW_EVERY */
const rampPool = ["PHYS_ZDA", ...[1, 2, 3].flatMap(t => Array.from({ length: 8 }, (_, i) => "PHYS_T" + t + String.fromCharCode(65 + i)))];
const tierOf = c => c.startsWith("PHYS_ZD") ? 0 : +c[6];
async function rampRun(salt, answers) {   // answers[i]: true / false = a graded first pick on slot i + 1, undefined = shown, not answered
  const { ramp, rampAnswer, qNew, qShow, qAnswer } = await import("../client/pure_logic_modules/shuffle.mjs");
  const st = qNew(salt), run = [];
  for (let i = 0; i < answers.length; i++) {
    const p = ramp(st, rampPool, tierOf);
    qShow(st, p.code); st.hist.push({ c: p.code }); run.push(p);
    if (answers[i] !== undefined && qAnswer(st, p.code, answers[i])) rampAnswer(st, p.code, answers[i], tierOf);
  }
  return { st, run };
}
test("ramp: a fresh state opens on the dead-easy, then only tier-1 codes", async () => {
  const { run } = await rampRun("a", Array(8).fill(undefined));
  assert.equal(run[0].code, "PHYS_ZDA");
  for (const p of run.slice(1)) assert.equal(tierOf(p.code), 1, p.code);
});
test("ramp: 2 clean first picks -> the next is tier 2; 2 misses in a row -> back to tier 1 (floor 1, cap 3)", async () => {
  const up = await rampRun("a", [undefined, true, true, undefined]);
  assert.equal(up.st.ramp.tier, 2);
  assert.equal(tierOf(up.run[3].code), 1, "slot 4 is the first re-injection (a seen tier 1)");
  assert.equal(up.run[3].why, "review");
  const up5 = await rampRun("a", [undefined, true, true, undefined, undefined]);
  assert.equal(tierOf(up5.run[4].code), 2, "after 2 clean, the next new one is tier 2");
  const one = await rampRun("a", [undefined, true, undefined]);
  assert.equal(tierOf(one.run[2].code), 1, "one clean is not enough");
  const down = await rampRun("a", [undefined, true, true, false, false, undefined]);
  assert.equal(down.st.ramp.tier, 1, "2 misses in a row drop a tier");
  assert.equal(tierOf(down.run[5].code), 1);
  const floor = await rampRun("a", [undefined, false, false, undefined]);
  assert.equal(floor.st.ramp.tier, 1, "never below tier 1");
  const top = await rampRun("a", [undefined, true, true, true, true, true, true, true, true]);
  assert.equal(top.st.ramp.tier, 3, "never above tier 3");
});
test("ramp: 1st miss resets the clean count only; a 2nd miss IN A ROW drops a tier; a clean answer ends the run (PLAN §6.6)", async () => {
  const { rampAnswer } = await import("../client/pure_logic_modules/shuffle.mjs");
  const st = { ramp: { tier: 2, clean: 1 } };   // an old saved queue: no miss key
  assert.equal(rampAnswer(st, "PHYS_T2A", false, tierOf), 2, "1st miss: tier stays");
  assert.equal(st.ramp.clean, 0, "1st miss: the clean count starts over");
  assert.equal(rampAnswer(st, "PHYS_T2B", false, tierOf), 1, "2nd miss in a row: down one");
  assert.equal(rampAnswer(st, "PHYS_T1A", false, tierOf), 1, "floor 1");
  const run = { ramp: { tier: 3, clean: 0 } };
  rampAnswer(run, "PHYS_T3A", false, tierOf); rampAnswer(run, "PHYS_T3B", true, tierOf);
  assert.equal(rampAnswer(run, "PHYS_T3C", false, tierOf), 3, "miss, clean, miss: the clean ended the run, no drop");
  assert.equal(rampAnswer(run, "PHYS_T3D", false, tierOf), 2, "then a 2nd in a row drops");
  assert.equal(rampAnswer(run, "PHYS_T2A", false, tierOf), 2, "the drop ends the run: a 3rd miss starts a new one");
  const dead = { ramp: { tier: 2, clean: 0, miss: 1 } };
  rampAnswer(dead, "PHYS_ZDA", false, tierOf);
  assert.deepEqual(dead.ramp, { tier: 2, clean: 0, miss: 1 }, "a dead-easy moves nothing");
  assert.equal(JSON.parse(JSON.stringify(run)).ramp.miss, 1, "the run rides in the saved queue");
});
test("ramp: from item 4, one seen code comes back every REVIEW_EVERY (slot 9 is a re-injection)", async () => {
  const { REVIEW_FROM, REVIEW_EVERY } = await import("../client/pure_logic_modules/shuffle.mjs");
  assert.equal(REVIEW_FROM, 4); assert.equal(REVIEW_EVERY, 5);
  const { run } = await rampRun("a", Array(14).fill(true));
  const earlier = new Set(run.slice(0, 8).map(p => p.code));
  assert.ok(earlier.has(run[8].code), "slot 9 re-shows a seen code: " + run[8].code);
  assert.equal(run[8].why, "review");
  assert.notEqual(run[8].code, "PHYS_ZDA", "never the dead-easy opener");
  assert.notEqual(run[8].code, run[7].code, "never the one just shown");
  for (const [i, p] of run.entries()) if (![3, 8, 13].includes(i)) assert.notEqual(p.why, "review", "slot " + (i + 1));
});
test("ramp: skipAhead jumps a tier (cap 3)", async () => {
  const { ramp, skipAhead, qNew, qShow } = await import("../client/pure_logic_modules/shuffle.mjs");
  const st = qNew("a"); qShow(st, ramp(st, rampPool, tierOf).code);
  skipAhead(st); assert.equal(tierOf(ramp(st, rampPool, tierOf).code), 2);
  skipAhead(st); assert.equal(tierOf(ramp(st, rampPool, tierOf).code), 3);
  skipAhead(st); assert.equal(st.ramp.tier, 3);
});
test("ramp: reload (same salt, JSON round trip) gives the same order", async () => {
  const { ramp } = await import("../client/pure_logic_modules/shuffle.mjs");
  const ans = [undefined, true, false, true, true, undefined, true, true, false, true];
  const a = await rampRun("s9", ans), b = await rampRun("s9", ans);
  assert.deepEqual(a.run.map(p => p.code), b.run.map(p => p.code));
  const back = JSON.parse(JSON.stringify(a.st));
  assert.deepEqual(ramp(back, rampPool, tierOf), ramp(a.st, rampPool, tierOf));
  assert.notDeepEqual((await rampRun("other", ans)).run.map(p => p.code), a.run.map(p => p.code), "the salt changes the order");
});
test("ramp: no item at the current tier -> the nearest tier still serves; an empty pool -> null", async () => {
  const { ramp, qNew, qShow } = await import("../client/pure_logic_modules/shuffle.mjs");
  const st = qNew("a"), pool = ["PHYS_T3A", "PHYS_T3B"], run = [];
  for (let i = 0; i < 5; i++) { const p = ramp(st, pool, tierOf); qShow(st, p.code); run.push(p.code); }
  assert.deepEqual([...run.slice(0, 2)].sort(), pool, "tier 3 only: still served, each once first");
  assert.equal(ramp(qNew("a"), [], tierOf), null);
});

/* todo 121 (live served PHYS_C3Z, the `a` twin of PHYS_WYS, to a fresh device): a twin stays out of the deck until its template's miss */
const twinItems = { PHYS_T1A: {}, PHYS_A1A: { twin: "a", parent_template: "PHYS_T1A" }, PHYS_B1A: { twin: "b", parent_template: "PHYS_T1A" },
  PHYS_T1B: {}, PHYS_A1B: { twin: "a", parent_template: "PHYS_T1B" }, PHYS_A1C: { twin: "a", parent_template: "PHYS_GONE" } };
const twinCodes = Object.keys(twinItems), twinOf = c => twinItems[c];
test("twinGate: a fresh device's ramp never serves an a / b twin before its template's miss", async () => {
  const { twinGate, ramp, qNew, qShow } = await import("../client/pure_logic_modules/shuffle.mjs");
  for (const salt of Array.from({ length: 40 }, (_, i) => "t" + i)) {
    const st = qNew(salt), run = [];
    for (let i = 0; i < 4; i++) { const p = ramp(st, twinGate(twinCodes, twinOf, st.seen), () => 1); qShow(st, p.code); run.push(p.code); }
    assert.ok(!run.some(c => ["PHYS_A1A", "PHYS_B1A", "PHYS_A1B"].includes(c)), `${salt}: ${run}`);
  }
});
test("twinGate: the template's graded miss lets its twins in (only its own); a twin whose template is not in the deck plays", async () => {
  const { twinGate, qNew, qShow, qAnswer } = await import("../client/pure_logic_modules/shuffle.mjs");
  const st = qNew("s");
  assert.deepEqual(twinGate(twinCodes, twinOf, st.seen), ["PHYS_T1A", "PHYS_T1B", "PHYS_A1C"]);
  qShow(st, "PHYS_T1A"); qAnswer(st, "PHYS_T1A", true);
  assert.deepEqual(twinGate(twinCodes, twinOf, st.seen), ["PHYS_T1A", "PHYS_T1B", "PHYS_A1C"], "a right answer opens nothing");
  qShow(st, "PHYS_T1B"); qAnswer(st, "PHYS_T1B", false);
  assert.deepEqual(twinGate(twinCodes, twinOf, st.seen), ["PHYS_T1A", "PHYS_T1B", "PHYS_A1C"], "TQ-E9D561: its twin is still held on the next slot (no gap yet)");
  for (let i = 0; i < 3; i++) qShow(st, "PHYS_D" + i);            // GAPS[0] others shown since the miss
  assert.deepEqual(twinGate(twinCodes, twinOf, st.seen), ["PHYS_T1A", "PHYS_T1B", "PHYS_A1B", "PHYS_A1C"]);
  assert.deepEqual(twinGate(twinCodes, () => undefined, {}), twinCodes, "an unknown item plays");
});
test("twinGate leaves the mock alone: mockList still picks a twin per template", async () => {
  const { mockList } = await import("../client/pure_logic_modules/shuffle.mjs");
  const items = [{ code: "PHYS_T1A", exam_q: 1 }, { code: "PHYS_A1A", twin: "a", parent_template: "PHYS_T1A" }];
  assert.deepEqual(mockList(items, "s"), ["PHYS_A1A"]);
});

/* ---------- the night-before mock (W103b; PLAN §6.9): 20 PE3 questions in exam order, one try each, then the misses ---------- */
const X = (code, title, more = {}) => ({ code, title, ...more });
/* today's BANK_P3X shape: no twin / parent_template / exam_q; the exam position is only in the title */
const titleBank = [
  X("PHYS_Q11", "Quiz 11 Q1: hoop pulley"),
  X("PHYS_T3", "X3 Q3 rectangle centre of gravity, practice"),
  X("PHYS_T1", "X3 Q1 rod on two strings, practice"),
  X("PHYS_W1", "X3 Q1 twin rod numbers"),
  X("PHYS_K1", "X3 Q1 twist rod tension"),
  X("PHYS_T2", "X3 Q2 rolling sphere, practice"),
  X("PHYS_C", "X3 Q10-11 floating concept check"),
  X("PHYS_T20", "X3 Q20 bulb ice to steam, practice"),
];
test("mockList, title fallback: the templates themselves, in exam order (X3 Qn), twins / twists / ranges / other items left out", async () => {
  const { mockList } = await import("../client/pure_logic_modules/shuffle.mjs");
  assert.deepEqual(mockList(titleBank, "s"), ["PHYS_T1", "PHYS_T2", "PHYS_T3", "PHYS_T20"]);
});
/* the SCHEMA.md twin shape (twin a|b + parent_template), and exam_q preferred over the title */
const twinBank = [
  X("PHYS_T2", "rolling sphere", { exam_q: 2 }),
  X("PHYS_T1", "X3 Q9 says the title, exam_q wins", { exam_q: 1 }),
  X("PHYS_A1", "a", { twin: "a", parent_template: "PHYS_T1" }),
  X("PHYS_B1", "b", { twin: "b", parent_template: "PHYS_T1" }),
  X("PHYS_A2", "a", { twin: "a", parent_template: "PHYS_T2" }),
];
test("mockList, twin shape: exam_q orders; one twin of each template by hash(salt + n), stable for a salt; no twin -> the template", async () => {
  const { mockList } = await import("../client/pure_logic_modules/shuffle.mjs");
  const a = mockList(twinBank, "s1");
  assert.equal(a.length, 2);
  assert.ok(["PHYS_A1", "PHYS_B1"].includes(a[0]), "Q1 plays a twin of its template");
  assert.equal(a[1], "PHYS_A2", "Q2 has one twin");
  assert.deepEqual(mockList(twinBank, "s1"), a, "a reload agrees");
  const picks = new Set(Array.from({ length: 40 }, (_, i) => mockList(twinBank, "s" + i)[0]));
  assert.deepEqual([...picks].sort(), ["PHYS_A1", "PHYS_B1"], "the salt picks a or b");
  assert.deepEqual(mockList([twinBank[0], twinBank[1]], "s1"), ["PHYS_T1", "PHYS_T2"], "no twins: the templates");
  assert.deepEqual(mockList([], "s"), []);
});
test("mockNext / mockAnswer: the list once in order, one graded first pick each, then the score and the misses in exam order, then done", async () => {
  const { mockNew, mockNext, mockAnswer, mockOn } = await import("../client/pure_logic_modules/shuffle.mjs");
  const m = mockNew(["Q1", "Q2", "Q3", "Q4"]);
  const seen = [];
  for (const [c, ok] of [["Q1", true], ["Q2", false], ["Q3", null], ["Q4", true]]) {
    const n = mockNext(m);
    assert.deepEqual(n, { code: c, end: false });
    assert.equal(mockOn(m, c), true, "the mock phase: no hints on " + c);
    if (ok !== null) { assert.equal(mockAnswer(m, c, ok), true); assert.equal(mockAnswer(m, c, true), false, "only the first pick counts"); }
    seen.push(c);
  }
  assert.equal(mockAnswer(m, "ZZ", true), false, "not a mock question");
  const back = JSON.parse(JSON.stringify(m));                     // the saved queue round trip
  assert.deepEqual(mockNext(back), { code: "Q2", end: true, score: 2, of: 4 }, "the score line comes with the first miss");
  assert.equal(mockOn(back, "Q2"), false, "a miss comes back with the normal flow");
  assert.equal(mockAnswer(back, "Q2", true), false, "the replay is not scored");
  assert.deepEqual(mockNext(back), { code: "Q3", end: false }, "a skipped one is a miss");
  assert.equal(mockNext(back), null, "then the normal queue");
  assert.equal(back.done, true);
  const clean = mockNew(["Q1"]); mockNext(clean); mockAnswer(clean, "Q1", true);
  assert.deepEqual(mockNext(clean), { code: null, end: true, score: 1, of: 1 }, "no misses: the score, then the normal queue");
  assert.equal(mockNext(clean), null);
  assert.equal(mockOn(null, "Q1"), false);
});

/* ---------- families met (todo 103 MUST 1, PLAN §6.7; lifts Tony #32 "some students loop on one Q") ----------
   a family = one exam position (mockList's examQ); met after a clean (first pick right) twin; no twin in the bank yet -> a clean template */
const clean = (...cs) => Object.fromEntries(cs.map(c => [c, { n: 1, right: 1, miss: 0 }]));
const missed = (...cs) => Object.fromEntries(cs.map(c => [c, { n: 2, right: 0, miss: 2 }]));
test("familiesMet, today's title shape: a family with a title twin / twist needs a clean one of those; a twinless family, its template", async () => {
  const { familiesMet } = await import("../client/pure_logic_modules/shuffle.mjs");
  assert.deepEqual(familiesMet(titleBank, {}), { met: 0, of: 4 }, "Q1 Q2 Q3 Q20; the range and the other quiz are no family");
  assert.deepEqual(familiesMet(titleBank, clean("PHYS_T2", "PHYS_T3", "PHYS_Q11", "PHYS_C")), { met: 2, of: 4 }, "twinless Q2 / Q3: the template");
  assert.deepEqual(familiesMet(titleBank, clean("PHYS_T1")), { met: 0, of: 4 }, "Q1 has a twin: its template alone is not enough");
  assert.deepEqual(familiesMet(titleBank, clean("PHYS_K1")), { met: 1, of: 4 }, "a clean twist meets Q1");
  assert.deepEqual(familiesMet(titleBank, { ...missed("PHYS_W1", "PHYS_T20"), ...clean("PHYS_T1") }), { met: 0, of: 4 }, "a missed twin / template meets nothing");
});
test("familiesMet, the SCHEMA twin shape: a twin's family is its template's exam_q; only a clean twin meets it; no families -> of 0", async () => {
  const { familiesMet } = await import("../client/pure_logic_modules/shuffle.mjs");
  assert.deepEqual(familiesMet(twinBank, clean("PHYS_T1", "PHYS_T2")), { met: 0, of: 2 }, "both have twins: templates do not count");
  assert.deepEqual(familiesMet(twinBank, clean("PHYS_B1")), { met: 1, of: 2 }, "a clean b meets Q1");
  assert.deepEqual(familiesMet(twinBank, clean("PHYS_A1", "PHYS_B1", "PHYS_A2")), { met: 2, of: 2 }, "one per family, never more");
  assert.deepEqual(familiesMet([twinBank[0], twinBank[1]], clean("PHYS_T1")), { met: 1, of: 2 }, "no twins yet: the template");
  assert.deepEqual(familiesMet([X("CALC1_R01", "Practice Exam 2, Question 1"), X("CALC1_R02", "")], clean("CALC1_R01")), { met: 0, of: 0 }, "a non-family bank");
  assert.deepEqual(familiesMet([], {}), { met: 0, of: 0 });
});

/* ---------- Exam-3 family spacing (Tony Nov 5: two cards of one exam question never within 3 slots) ----------
   60 picks over the real BANK_P3X (tests/fixtures/p3x-queue.json, a slim copy of the built bank) through ramp() and qPick(). */
import { readFileSync } from "node:fs";
import { ramp, rampAnswer, twinGate, familyOf } from "../client/pure_logic_modules/shuffle.mjs";
const P3X = JSON.parse(readFileSync(new URL("./fixtures/p3x-queue.json", import.meta.url), "utf8"));
const P3X_BY = new Map(P3X.map(p => [p.code, p]));
const FAMKEY = familyOf(c => P3X_BY.get(c), family);
const P3X_TIER = c => P3X_BY.get(c).noob.tier;
function famSim(picker, k = 60, salt = "fam") {
  const st = qNew(salt), served = [], bad = [], pairs = [];
  for (let i = 0; i < k; i++) {
    const pool = twinGate(P3X.map(p => p.code), c => P3X_BY.get(c), st.seen);
    const recent = served.slice(-3).map(FAMKEY);
    const p = picker(st, pool), f = FAMKEY(p.code);
    if (recent.includes(f)) { pairs.push(i); if (pool.some(c => !recent.includes(FAMKEY(c)))) bad.push(`slot ${i + 1}: ${p.code} (${f}) after ${served.slice(-3).join(",")}`); }
    qShow(st, p.code); served.push(p.code);
    const right = i % 3 !== 0;                                   // a mix of right and wrong first picks, so reviews and redos happen
    if (qAnswer(st, p.code, right)) rampAnswer(st, p.code, right, P3X_TIER);
  }
  return { bad, pairs, served };
}
for (const salt of ["fam", "a", "b", "c"]) {
  test(`family spacing: ramp, 60 picks, no card of a family within 3 slots of its family (${salt})`, () => {
    const r = famSim((st, pool) => ramp(st, pool, P3X_TIER, FAMKEY), 60, salt);
    assert.deepEqual(r.bad, []);
  });
  test(`family spacing: qPick, 60 picks, no card of a family within 3 slots of its family (${salt})`, () => {
    const r = famSim((st, pool) => qPick(st, pool, family, FAMKEY), 60, salt);
    assert.deepEqual(r.bad, []);
  });
}

/* SCHEMA.md "Twins": the redo of a family member serves an unseen twin, not the same item verbatim (AC4) */
test("redoPick: family [T, a, b]; a miss on T redoes as a or b, then least recently seen, never the same code twice", () => {
  const items = { T: {}, a: { parent_template: "T" }, b: { parent_template: "T" }, X: {} };
  const itemOf = c => items[c], st = qNew("s"), deck = ["T", "a", "b", "X"];
  const show = c => { qShow(st, c); return c; };
  const again = code => ({ code, redeem: true, again: true, why: "miss" });
  let dn = 0; const advance = n => { for (let i = 0; i < n; i++) qShow(st, "DUMMY" + dn++); };   // other questions shown (slots pass)
  show("T"); qAnswer(st, "T", false);                              // a miss on the template
  advance(3);                                                      // the redo gap (GAPS[0]) before a real redo can be picked
  let p = redoPick(st, again("T"), deck, itemOf, "T");
  assert.ok(p.code === "a" || p.code === "b", "an unseen twin instead of T: " + p.code);
  assert.equal(p.from, "T", "the twin stands in for T's redo");
  const first = show(p.code);
  p = redoPick(st, again("T"), deck, itemOf, first);               // the other twin is still unseen
  assert.ok(["a", "b"].includes(p.code) && p.code !== first, "the other twin: " + p.code);
  let cur = show(p.code);
  for (let i = 0; i < 6; i++) {                                    // all seen: least recently seen, never the same code twice in a row
    advance(8);                                                    // cur was just shown (wait SKIP): its redo gap must pass first (TQ-E9D561)
    p = redoPick(st, again(cur), deck, itemOf, cur);
    const oldest = ["T", "a", "b"].filter(c => c !== cur).sort((x, y) => st.seen[x].last - st.seen[y].last)[0];
    assert.notEqual(p.code, cur, "never the same code twice");
    assert.equal(p.code, oldest, "least recently seen");
    cur = show(p.code);
  }
  assert.equal(redoPick(st, { code: "X", redeem: true, again: true }, deck, itemOf, "T").code, "X", "a lone item is served as picked");
  assert.equal(redoPick(st, { code: "T", again: false }, deck, itemOf, null).code, "T", "a fresh pick is left alone");
});
test("TQ-E9D561: redoPick serves no twin before the origin's wait is out; the twin comes at the first redo gap", () => {
  const items = { T: {}, a: { parent_template: "T" }, b: { parent_template: "T" }, X: {} };
  const itemOf = c => items[c], st = qNew("e9"), deck = ["T", "a", "b", "X"], again = code => ({ code, redeem: true, again: true, why: "miss" });
  qShow(st, "T"); qAnswer(st, "T", false);                          // miss at slot 1 (wait GAPS[0] = 3)
  assert.equal(redoPick(st, again("T"), deck, itemOf, "T").code, "T", "slot +1: no twin right behind the wrong question");
  qShow(st, "D1"); qShow(st, "D2");                                 // 2 others shown
  assert.equal(redoPick(st, again("T"), deck, itemOf, "D2").code, "T", "still inside the gap");
  qShow(st, "D3");                                                  // 3 others shown: the gap is out
  const p = redoPick(st, again("T"), deck, itemOf, "D3");
  assert.ok(["a", "b"].includes(p.code) && p.from === "T", "at the gap the twin stands in: " + p.code);
});
test("TQ-E9D561: in the qPick + twinGate pipeline the twin never comes within GAPS[0] others of the miss", () => {
  const T = "PHYS_QT0", tw = ["PHYS_QA0", "PHYS_QB0"];
  const items = { [T]: {}, PHYS_QA0: { parent_template: T }, PHYS_QB0: { parent_template: T } };
  const fillers = Array.from({ length: 24 }, (_, i) => `PHYS_${"ABCDEFGH"[i % 8]}${i}`);
  for (const c of fillers) items[c] = {};
  const pool = [T, ...tw, ...fillers], itemOf = c => items[c];
  const topicOf = c => (c === T || tw.includes(c)) ? "FAMT" : family(c);
  for (let s = 0; s < 10; s++) {
    const st = qNew("e9pipe" + s); let miss = null, twin = null;
    for (let i = 0; i < 60 && twin == null; i++) {
      const deck = twinGate(pool, itemOf, st.seen);
      const p0 = qPick(st, deck, topicOf); if (!p0) break;
      const p = redoPick(st, p0, deck, itemOf, st.hist.at(-1)?.c || null);
      qShow(st, p.code); st.hist.push({ c: p.code });
      const right = !(p.code === T && miss == null);
      if (p.code === T && miss == null) miss = st.pos;
      qAnswer(st, p.code, right);
      if (tw.includes(p.code) && miss != null) twin = st.pos;
    }
    assert.ok(miss != null && twin != null, `salt ${s}: template missed and a twin served`);
    assert.ok(twin - miss - 1 >= GAPS[0], `salt ${s}: twin at ${twin}, miss at ${miss} (${twin - miss - 1} others)`);
  }
});
test("E-TEST-30: no twin within GAPS[0] others of a miss via twinGate or redoPick; at the gap, and for an unknown template, it is fine", async () => {
  const { twinGate } = await import("../client/pure_logic_modules/shuffle.mjs");
  const items = { T: {}, a: { parent_template: "T" }, b: { parent_template: "T" }, O: { parent_template: "GONE" },
    D1: {}, D2: {}, D3: {}, D4: {} };
  const deck = ["T", "a", "b", "O", "U", "D1", "D2", "D3", "D4"], itemOf = c => items[c], againT = { code: "T", redeem: true, again: true };
  const st = qNew("e30"); qShow(st, "T"); qAnswer(st, "T", false);           // the miss, slot 1
  for (let d = 0; d < GAPS[0]; d++) {
    const gated = twinGate(deck, itemOf, st.seen);
    assert.ok(!gated.includes("a") && !gated.includes("b"), `twinGate serves a twin ${d} other(s) after the miss`);
    assert.equal(redoPick(st, againT, deck, itemOf, st.hist.at(-1)?.c || "T").code, "T", `redoPick substitutes a twin ${d} other(s) after the miss`);
    if (d === 0) assert.ok(gated.includes("O") && gated.includes("U"), "a twin whose template is not in the deck / an unknown item plays at once");
    qShow(st, "D" + (d + 1));                                                // one more other shown
  }
  assert.ok(twinGate(deck, itemOf, st.seen).includes("a"), "at GAPS[0] others the gate lets the twin in");
  const p = redoPick(st, againT, deck, itemOf, "D3");
  assert.ok(["a", "b"].includes(p.code) && p.from === "T", "at GAPS[0] others redoPick stands the twin in: " + p.code);
});
test("TQ-2FDA67: once its twin pays the redo, the original rests FAR (normal pile), not at its miss gap", async () => {
  const { twinPaid, FAR } = await import("../client/pure_logic_modules/shuffle.mjs");
  const T = "PHYS_QT0", tw = ["PHYS_QA0", "PHYS_QB0"];
  const items = { [T]: {}, PHYS_QA0: { parent_template: T }, PHYS_QB0: { parent_template: T } };
  const fillers = Array.from({ length: 24 }, (_, i) => `PHYS_${"ABCDEFGH"[i % 8]}${i}`);
  for (const c of fillers) items[c] = {};
  const pool = [T, ...tw, ...fillers], itemOf = c => items[c];
  const topicOf = c => (c === T || tw.includes(c)) ? "FAMT" : family(c);
  const st = qNew("tg0"); let miss = null, twin = null, paid = null; const seq = [];
  for (let i = 0; i < 90 && (twin == null || seq.filter(c => c === T).length < 2); i++) {
    const deck = twinGate(pool, itemOf, st.seen);
    const p0 = qPick(st, deck, topicOf); if (!p0) break;
    const p = redoPick(st, p0, deck, itemOf, seq.at(-1) || null);
    if (p.from) { twinPaid(st, p.from); paid = { at: st.pos + 1, from: p.from, wait: st.seen[p.from].wait, owe: st.seen[p.from].owe, gapIdx: st.seen[p.from].gapIdx }; }
    qShow(st, p.code); seq.push(p.code);
    const right = !(p.code === T && miss == null);
    if (p.code === T && miss == null) miss = st.pos;
    qAnswer(st, p.code, right);
    if (tw.includes(p.code) && twin == null && miss != null) twin = st.pos;
  }
  assert.ok(miss != null && twin != null, "the template was missed and a twin served");
  assert.ok(paid && paid.from === T && paid.owe === false && paid.wait === FAR && paid.gapIdx === 0, "the twin's showing paid T into the normal pile: " + JSON.stringify(paid));
  const back = seq.map((c, i) => c === T ? i + 1 : 0).filter(s => s > miss)[0];
  const cap = Math.min(FAR, pool.length - 1);                         // qPick caps every wait at n - 1
  assert.ok(back && back - miss - 1 >= cap, `T back at ${back} after only ${back - miss - 1} others (rest ${cap})`);
});
test("E-TEST-29: twinPaid clears owe, wait and gapIdx together (a wrong or right qAnswer setting all fields is correct)", async () => {
  const { twinPaid, FAR } = await import("../client/pure_logic_modules/shuffle.mjs");
  const triple = s => [s.owe, s.wait, s.gapIdx];
  const st = qNew("e29"); qShow(st, "T"); qAnswer(st, "T", false);      // a miss: owed, back after GAPS[0]
  assert.deepEqual(triple(st.seen.T), [true, GAPS[0], 1]);
  const { last, miss } = st.seen.T;
  twinPaid(st, "T");                                                   // the twin's showing pays the template's redo
  assert.deepEqual(triple(st.seen.T), [false, FAR, 0], "twin-pay leaving only owe cleared (wait/gapIdx stale) resurfaces T at its miss gap");
  assert.equal(st.seen.T.last, last, "last stays the template's own showing slot");
  assert.equal(st.seen.T.miss, miss, "the miss count is history, not debt");
  const r = qNew("e29r"); qShow(r, "T"); qAnswer(r, "T", true);
  assert.deepEqual(triple(r.seen.T), [false, FAR, 0], "a right qAnswer sets the same paid triple: fine");
  const w = qNew("e29w"); qShow(w, "T"); qAnswer(w, "T", false);
  assert.deepEqual(triple(w.seen.T), [true, GAPS[0], 1], "a wrong qAnswer sets the owed triple: fine");
});
test("AC6: an uploaded twin bank keeps its twin fields through screenBank, and the redo rule holds on its items", async () => {
  const { screenBank } = await import("../client/pure_logic_modules/codes.mjs");
  const { readFileSync } = await import("node:fs");
  const doc = JSON.parse(readFileSync(new URL("./fixtures/BANK_TWN1.json", import.meta.url), "utf8")), by = new Map();
  doc.bank = "BANK_TWN1";
  const r = screenBank(doc, () => null);
  for (const p of r.kept) by.set(p.code, p);
  assert.equal(r.kept.length, 4);
  assert.deepEqual([...by.values()].map(p => p.twin), [null, "a", "b", null]);
  assert.equal(by.get("TWN1_T002").twin_topic, "New scenario");
  const st = qNew("u"), deck = [...by.keys()];
  qShow(st, "TWN1_T001"); qAnswer(st, "TWN1_T001", false);
  for (let i = 0; i < 3; i++) qShow(st, "DUMMY" + i);              // the redo gap (GAPS[0]) passes, as in a real queue
  const p = redoPick(st, { code: "TWN1_T001", redeem: true, again: true }, deck, c => by.get(c), "TWN1_T001");
  assert.equal(p.code, "TWN1_T002");
});

test("listTree: seen twins only, kind nodes need 2 seen kinds, letters follow first-served order", () => {
  const items = new Map([["T", {}], ["A1", { twin: "a", parent_template: "T", twin_topic: "New scenario" }], ["A2", { twin: "a", parent_template: "T", twin_topic: "New scenario" }],
    ["B1", { twin: "b", parent_template: "T", twin_topic: "Twisted" }], ["L", {}], ["O", { twin: "a", parent_template: "GONE" }]]);
  const of = c => items.get(c), codes = [...items.keys()];
  const seen = (s, f = {}) => Object.fromEntries(s.map(c => [c, { n: 1, last: 1, ...(f[c] != null ? { f: f[c] } : {}) }]));
  assert.deepEqual(listTree(["X", "Y"], () => ({}), {}), [{ c: "X" }, { c: "Y" }]);                       // no twins: flat, as today
  const none = listTree(codes, of, {});
  assert.deepEqual(none.map(e => e.c), ["T", "L", "O"]);                                                  // unseen twins have no row; a twin without its template stays a row
  assert.equal(none[0].fam, null);                                                                         // nothing seen: no chevron, no count
  const one = listTree(codes, of, seen(["T", "B1"]))[0].fam;
  assert.deepEqual(one.kids, [{ c: "B1", letter: "a" }]); assert.equal(one.kinds, null);                  // the only seen twin is a, whatever its file place; one kind: no kind node
  const two = listTree(codes, of, seen(["T", "B1", "A2"], { T: 0, B1: 1, A2: 2 }))[0].fam;
  assert.deepEqual(two.kids, [{ c: "B1", letter: "a" }, { c: "A2", letter: "b" }]);                        // first served first, not file order (A2 is earlier in the file)
  assert.deepEqual(two.kinds.map(k => k.topic), ["Twisted", "New scenario"]);                             // kind nodes follow their first kid
  assert.deepEqual(two.all, ["T", "A2", "B1"]);                                                           // the root mark keeps file order
  const oldSeen = { T: { n: 1, last: 1 }, A1: { n: 1, last: 1 }, B1: { n: 1, last: 1 }, A2: { n: 1, last: 1, f: 2 } };
  assert.deepEqual(listTree(codes, of, oldSeen)[0].fam.kids, [{ c: "A2", letter: "a" }, { c: "A1", letter: "b" }, { c: "B1", letter: "c" }]);   // records without f sort after, then file order
});
test("qShow stamps f at the first showing; a re-showing keeps it", () => {
  const st = qNew("f");
  qShow(st, "B1");
  assert.equal(st.seen.B1.f, 1);
  qShow(st, "B1");
  assert.equal(st.seen.B1.f, 1, "a letter never changes once given");
  assert.equal(qMigrate(qNew("m"), ["B1"], () => ({ done: "correct" })).seen.B1.f, 0, "a migrated mark was seen first");
});

/* ---------- two queue-order bugs (Dec 9): twin spacing after a template's miss, and a twin redo resting its template ---------- */
const bugItems = { CSCI26_WYS: {}, PHYS_C3Z: { twin: "a", parent_template: "CSCI26_WYS" }, PHYS_D4Z: { twin: "b", parent_template: "CSCI26_WYS" } };
for (let i = 0; i < 40; i++) bugItems["MATH_" + "ABCDEFGH"[i % 8] + i] = {};
const bugPool = Object.keys(bugItems), bugOf = c => bugItems[c], bugFam = familyOf(bugOf, family), BUG_TWINS = ["PHYS_C3Z", "PHYS_D4Z"];
test("twin spacing: a template's miss keeps its twins (a different code prefix) out for the next 3 slots", () => {
  const st = qNew("bug1");
  for (const c of bugPool) if (c.startsWith("MATH_")) st.seen[c] = { n: 1, right: 1, miss: 0, last: -100, wait: FAR, gapIdx: 0, owe: false, first: "right", redeem: false, retry: 0 };
  qShow(st, "CSCI26_WYS"); qAnswer(st, "CSCI26_WYS", false);
  for (let i = 1; i <= GAPS[0]; i++) {
    const deck = twinGate(bugPool, bugOf, st.seen);
    const p = qPick(st, deck, family, bugFam);
    assert.ok(!BUG_TWINS.includes(p.code), `slot ${st.pos + 1} served ${p.code} right after the template's miss`);
    qShow(st, p.code); qAnswer(st, p.code, true);
  }
});
test("twin redo: the twin's showing pays the template's debt and rests it FAR from the twin's slot", () => {
  const st = qNew("bug2"), X = "CSCI26_WYS", T = "PHYS_C3Z";
  qShow(st, X); qAnswer(st, X, false);
  qShow(st, T, X);                                        // nav.js: a redoPick showing, from: X
  assert.deepEqual([st.seen[X].owe, st.seen[X].wait, st.seen[X].last], [false, FAR, st.pos], "X rests like a right answer, from T's slot");
  for (let i = 1; i <= GAPS[0]; i++) {
    const p = qPick(st, bugPool, family, bugFam);
    assert.notEqual(p.code, X, `slot ${st.pos + 1} served X before its rest`);
    qShow(st, p.code); qAnswer(st, p.code, true);
  }
  qAnswer(st, T, false);                                  // T's own miss still owes T's redo (unchanged)
  assert.equal(st.seen[T].owe, true);
  assert.equal(st.seen[X].owe, false);
  assert.deepEqual([st.seen[X].wait, st.seen[X].last], [FAR, 2], "X's rest is untouched by T's later miss");
});
