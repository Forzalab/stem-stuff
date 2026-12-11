// JB2 Barnum toast pools (nudge-lines.js c1/c2/c3/first) + the copy lint that guards them:
// every pool line passes lint, lint flags one bad example per rule, old pools keep their counts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { lint } from "./helpers/barnum-lint.mjs";

const read = f => readFileSync(new URL(f, import.meta.url), "utf8");
const LINES = (() => {   // direct read: c1/c2/c3/first are non-enumerable
  const w = {}; w.window = w;
  vm.runInNewContext(read("../client/resources/texts/nudge-lines.js"), w);
  return w.__stemNudgeLines;
})();
const NEW = { c1: 3, c2: 6, c3: 6, first: 6 };
const OLD = { S2: 7, S6: 7, Q: 7, hold_mid: 6, hold_arrow: 6, hold_end: 6 };

test("pools: c1/c2/c3/first exist with the planned sizes and every line passes lint", () => {
  for (const [k, n] of Object.entries(NEW)) {
    assert.ok(Array.isArray(LINES[k]), k + " missing");
    assert.equal(LINES[k].length, n, k);
    for (const l of LINES[k]) assert.deepEqual(lint(l), [], k + ": " + l);
  }
});

test("lint: one bad example per rule is flagged exactly once", () => {
  const bad = [
    ["go on go on go on go on go", /over 8 words/],
    ["Sometimes the first step hides away.", /over 34 characters/],
    ["Try 1 thing now.", /digit/],
    ["Tap B now.", /choice letter/],
    ["I noticed a pause.", /i noticed/],
    ["Just a guess, maybe.", /just a guess/],
    ["You are smart enough.", /ability word/],
    ["You'll get it soon.", /promise/],
  ];
  for (const [line, rule] of bad) {
    const p = lint(line);
    assert.equal(p.length, 1, line + ": " + p.join("; "));
    assert.match(p[0], rule, line);
  }
});

test("lint: the grouped phrasings are flagged too; hedged broad reads stay clean", () => {
  for (const l of ["I saw you pause.", "You clicked twice.", "I can't see you.", "This is right, surely."]) assert.ok(lint(l).length > 0, l);
  assert.deepEqual(lint("Part of you already knows. Tap it."), []);
  assert.deepEqual(lint("Tap a choice now."), [], "lowercase article a is not a choice letter");
});

test("old pools: S2/S6/Q/hold_* still exist with the same counts as before", () => {
  for (const [k, n] of Object.entries(OLD)) assert.equal(LINES[k]?.length, n, k);
});
