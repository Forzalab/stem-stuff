// 160 PR-B tool call theater: stages.js, the pure parts (Stages.feed: the line splitter) and the ONE status line tracker (G1) on a faked Date.
// The browser side (the status line in the sheet and the proof box) is tests/stages.pw.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = f => readFileSync(new URL(f, import.meta.url), "utf8");
function load(now = { t: 0 }) {
  const el = { innerHTML: "", dataset: {} };
  const w = { Date: { now: () => now.t }, setInterval: () => 1, clearInterval: () => {}, document: {} };
  w.window = w;
  vm.runInNewContext(read("../client/resources/texts/stage-lines.js"), w);
  vm.runInNewContext(read("../client/shell/stages/stages.js"), w);
  return { S: w.Stages, el, now };
}
const RS = "\x1e", ev = (stage, at) => RS + JSON.stringify({ stage, at }) + "\n";

test("feed: no event line = the text, byte for byte", () => {
  const { S } = load(), s = { buf: "" };
  for (const c of ["Hello ", "wor", "ld\n", "$x$ é"]) assert.deepEqual(JSON.parse(JSON.stringify(S.feed(s, c))), { text: c, events: [] });
});
test("feed: an event after text with no newline; a chunk cut mid-line waits for its newline", () => {
  const { S } = load(), s = { buf: "" }, e = ev("write", "start");
  assert.deepEqual(JSON.parse(JSON.stringify(S.feed(s, "abc" + e.slice(0, 9)))), { text: "abc", events: [] });
  assert.deepEqual(JSON.parse(JSON.stringify(S.feed(s, e.slice(9) + "tail"))), { text: "tail", events: [{ stage: "write", at: "start" }] });
});
test("feed: a half event line at the very end is never text; a garbled line is dropped; an error line is an event", () => {
  const { S } = load(), s = { buf: "" };
  const r = JSON.parse(JSON.stringify(S.feed(s, "ok" + RS + "{nope}\n" + RS + '{"error":"S-ABCDE","why":"upstream"}\n' + RS + '{"sta')));
  assert.deepEqual(r, { text: "ok", events: [{ error: "S-ABCDE", why: "upstream" }] });
  assert.equal(s.buf.startsWith(RS), true);
});
test("feed: a Check body = events, then its JSON as the text", () => {
  const { S } = load(), s = { buf: "" }, body = ev("read", "start") + ev("read", "end") + '{"verdict":"wrong","triesLeft":2}\n';
  let text = "", n = 0;
  for (let i = 0; i < body.length; i += 7) { const r = S.feed(s, body.slice(i, i + 7)); text += r.text; n += r.events.length; }   // 7-char chunks
  assert.equal(n, 2);
  assert.deepEqual(JSON.parse(text), { verdict: "wrong", triesLeft: 2 });
});
test("tracker: ONE status line (gerund running, past done), no rows/duck/tick/ellipsis; the proof cap counts", () => {
  const { S, el, now } = load(), st = S.make({ host: () => el, cap: 25 });
  assert.match(el.innerHTML, /class="stg-line"/, "the line paints at once");
  assert.match(el.innerHTML, /Drafting the wish/, "initial wait line");
  assert.match(el.innerHTML, /stg-tx stg-run/, "running has the sweep class");
  assert.equal(el.innerHTML.includes("…"), false, "no ellipsis in the line");
  st.event({ stage: "read", at: "start" });
  assert.match(el.innerHTML, /Reading your proof/);
  now.t = 1300; st.paint(); assert.match(el.innerHTML, /1s \/ 25s/, "the cap counts from the start");
  st.event({ stage: "grade", at: "start" }); now.t = 2400; st.paint();
  assert.match(el.innerHTML, /Checking the steps/);
  st.event({ stage: "grade", at: "end" }); st.event({ stage: "grade", at: "start" }); now.t = 4500; st.paint();
  assert.match(el.innerHTML, /Double-checking/);
  st.finish(true);
  assert.match(el.innerHTML, /Double-checked/);
  assert.equal(el.innerHTML.includes("stg-run"), false, "the sweep stops when done");
  assert.equal((el.innerHTML.match(/class="stg-line"/g) || []).length, 1, "one status line, no duck / tick / rows");
  assert.equal(el.innerHTML.includes("…"), false, "no ellipsis");
});
test("tracker: finish(false) = no tick, the slow line; stop() clears; an event after finish is harmless", () => {
  const { S, el } = load(), st = S.make({ host: () => el });
  st.event({ stage: "write", at: "start" }); st.finish(false);
  assert.match(el.innerHTML, /Cluck is slow, try again/); assert.equal(el.innerHTML.includes("stg-run"), false);
  const b = load(), s2 = b.S.make({ host: () => b.el }); s2.event({ stage: "note", at: "start" }); s2.stop();
  assert.equal(b.el.innerHTML, ""); s2.event({ stage: "note", at: "end" }); assert.equal(b.el.innerHTML, "");
});
test("tracker: quiet() (first word, ui-v7) = the past tense, no sweep, held through later events; finish() still ends it", () => {
  const { S, el } = load(), st = S.make({ host: () => el });
  st.event({ stage: "write", at: "start" }); st.quiet();
  assert.match(el.innerHTML, /Drafted the wish/); assert.equal(el.innerHTML.includes("stg-run"), false); assert.match(el.innerHTML, /data-state="run"/);
  st.event({ stage: "note", at: "start" }); assert.match(el.innerHTML, /Drafted the wish/, "a later stage does not change the quiet line");
  const b = load(), s2 = b.S.make({ host: () => b.el }); s2.quiet(); s2.finish(false); assert.match(b.el.innerHTML, /Cluck is slow, try again/);
});
