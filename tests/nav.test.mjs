// nav.js titles (docs/design/NAV.md): problem.title, else plain text from the first text block, 60 chars at most.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { titleOf, fullTitle, texText, clip, triesSay, ahead } from "../client/answer/navigation/nav.js";

const bank = JSON.parse(readFileSync(new URL("../server/data/problems.json", import.meta.url), "utf8"));

test("every problem in problems.json gets a short plain title: no TeX, no markdown", () => {
  for (const p of bank.problems) {
    const t = titleOf({ ...p, title: undefined });
    assert.ok(t.length > 0 && t.length <= 60, `${p.code}: ${t}`);
    assert.ok(!/[\\$*`{}]/.test(t), `${p.code} not plain: ${t}`);   // "|" is fine: |A| is plain text
  }
});
test("fallback reads like the problem", () => {
  const by = c => titleOf({ ...bank.problems.find(p => p.code === c), title: undefined });
  assert.equal(by("CALC1_T6B"), "Let f(x)=(x³-8)/(x-2). A calculator gives:");
  assert.equal(by("CALC1_X2P"), "Solve for x: x+2=11");
  assert.equal(by("PHYS_F3N"), "A 4.0 kg block slides down a 30° ramp with μk = 0.20.");   // ends at a full sentence
});
test("authored title wins, trimmed and clipped", () => {
  assert.equal(titleOf({ title: "  Spring on an incline ", body: [{ type: "text", md: "x" }] }), "Spring on an incline");
  const long = titleOf({ title: "word ".repeat(30), body: [] });
  assert.ok(long.length <= 60 && long.endsWith("…"), long);
});
test("fullTitle keeps the whole title (the list row shows it; phone wraps, wide ellipsizes in CSS)", () => {
  const long = "A very long question title about simplifying rational expressions with common denominators and factoring quadratics completely";
  assert.equal(fullTitle({ title: long, body: [] }), long);
  assert.equal(fullTitle({ title: "  Spring on an incline ", body: [{ type: "text", md: "x" }] }), "Spring on an incline");
  const by = c => fullTitle({ ...bank.problems.find(p => p.code === c), title: undefined });
  assert.equal(by("CALC1_X2P"), "Solve for x: x+2=11");
  assert.equal(fullTitle({ body: [{ type: "graph", alt: "a plot" }] }), "");
  assert.equal(fullTitle(null), "");
});
test("TeX to text", () => {
  assert.equal(texText("\\dfrac{1}{2}mv^2"), "1/2mv²");
  assert.equal(texText("\\sqrt{x+1}\\,\\text{m}"), "√(x+1) m");
  assert.equal(texText("x^{-1} \\le \\pi"), "x⁻¹ ≤ π");
  assert.equal(clip("a".repeat(70)).length, 60);
});
test("no body text: empty title (the list shows the code)", () => {
  assert.equal(titleOf({ body: [{ type: "graph", alt: "a plot" }] }), "");
});
test("a row says the real tries left: a proof has 3, the default is 2", () => {
  assert.equal(triesSay({ x: 1, done: "open" }, 2), " 1 wrong, 1 try left.");
  assert.equal(triesSay({ x: 1, done: "open" }, 3), " 1 wrong, 2 tries left.");
  assert.equal(triesSay({ x: 2, done: "open" }, 3), " 2 wrong, 1 try left.");
  assert.equal(triesSay({ x: 2, done: "out" }, 2), " No tries left.");
  assert.equal(triesSay({ x: 1, done: "correct" }, 2), " Correct.");
});
test("a multi-part row with an open part says wrong tries, tries left (never No tries left); really out still says it", () => {
  assert.equal(triesSay({ x: 1, done: "open" }, 2, true), " 1 wrong, tries left.");
  assert.equal(triesSay({ x: 2, done: "open" }, 2, true), " 2 wrong, tries left.");
  assert.equal(triesSay({ x: 2, done: "out" }, 2, true), " No tries left.");
  assert.equal(triesSay({ x: 1, done: "correct" }, 2, true), " Correct.");
  assert.equal(triesSay({ x: 1, done: "open" }, 2), " 1 wrong, 1 try left.", "single-part wording changed");
});
test("ahead pays held entries on a copy and leaves the real queue untouched", () => {
  const real = {
    v: 1, salt: "s", pos: 2, then: null, hist: [{ c: "W", r: 0, redeem: false }], at: 0,
    seen: {
      W: { n: 1, right: 1, miss: 0, last: 2, wait: 30, gapIdx: 0, owe: false, first: "right", redeem: false, retry: 0, f: 1 },
      T: { n: 1, right: 0, miss: 1, last: 0, wait: 3, gapIdx: 1, owe: true, first: "wrong", redeem: false, retry: 0, f: 0 }
    }
  };
  real.hist.push({ c: "TW", r: 0, redeem: true, from: "T", then: "R", held: true });
  real.hist.push({ c: "U", r: 0, redeem: false, held: true });
  const untouched = structuredClone(real);
  const copy = ahead(real);
  assert.notEqual(copy, real);
  assert.deepEqual(real, untouched, "ahead mutated the real queue");
  assert.equal(real.hist[1].held, true);
  assert.equal(real.hist[2].held, true);
  assert.deepEqual([copy.pos, copy.then], [4, "R"]);
  assert.deepEqual(copy.seen.tw, undefined);
  assert.deepEqual([copy.seen.TW.n, copy.seen.TW.last, copy.seen.TW.f], [1, 3, 3]);
  assert.deepEqual([copy.seen.T.n, copy.seen.T.owe, copy.seen.T.wait, copy.seen.T.gapIdx, copy.seen.T.last], [1, false, 30, 0, 3]);
  assert.deepEqual([copy.seen.U.n, copy.seen.U.last, copy.seen.U.f], [1, 4, 4]);
  assert.equal(copy.hist[1].held, undefined);
  assert.equal(copy.hist[2].held, undefined);
  const plain = { v: 1, salt: "s", pos: 1, seen: {}, hist: [{ c: "A", r: 0, redeem: false }], at: 0 };
  assert.equal(ahead(plain), plain, "no held entry must use the real queue itself");
});
