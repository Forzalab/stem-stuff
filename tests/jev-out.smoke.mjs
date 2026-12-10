// JEV-OUT smoke: [jev] -> [output]. With JEV_TOAST on, a cluck_say line shows as a
// toast (stemToast.show) and the duck say seat (o.say) stays empty; with
// ?jevtoast=0 (the kill switch, stored like ?jev=0) the old say seat runs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SRC = readFileSync(new URL("../client/cluck/jev_nudges/intent.js", import.meta.url), "utf8");
const anchorEl = { id: "q" };

function load({ search = "", store = {} } = {}) {
  const shown = [];
  const win = {
    location: { search }, navigator: {}, URLSearchParams, performance: { now: () => 0 },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    document: { hidden: false, addEventListener: () => {}, querySelector: s => (s === "#q" ? anchorEl : null), getElementById: () => anchorEl },
    setInterval: () => 0,
    stemT: () => {},
    stemToast: { show: o => shown.push(o) },   // the toast seat, captured
  };
  win.window = win;
  vm.runInNewContext(SRC, win);
  return { win, store, shown };
}

/* one S2 nudge session on a fake clock: open at 0s, tick at 100s (depth 2 at the 45s fallback) */
function fireS2(win) {
  const said = [];
  let t = 0;
  const j = win.__stemJev.create(() => t, {}, {
    on: ["S2"], rand: () => 0, lines: { S2: ["jev-line"] },
    say: (l, st) => { said.push([l, st]); return true; },   // the duck say seat (old path)
  });
  t = 0; j.ev("q_open", { code: "A" });
  t = 100000; j.tick();
  return { j, said };
}

/* flag: default TRUE; ?jevtoast=0 stores stem-jev-toast=0 (persists), ?jevtoast=1 clears */
const def = load();
assert.equal(def.win.__stemJev.JEV_TOAST, true, "JEV_TOAST defaults on");
const off = load({ search: "?jevtoast=0" });
assert.equal(off.win.__stemJev.JEV_TOAST, false, "?jevtoast=0 turns JEV_TOAST off");
assert.equal(off.store["stem-jev-toast"], "0", "?jevtoast=0 is remembered in localStorage");
assert.equal(load({ store: off.store }).win.__stemJev.JEV_TOAST, false, "the kill switch persists on the next visit");
assert.equal(load({ search: "?jevtoast=1", store: off.store }).win.__stemJev.JEV_TOAST, true, "?jevtoast=1 turns it back on");

/* ON: the line goes to the toast, the say seat stays empty, both log lines present */
{
  const { win, shown } = load();
  const { j, said } = fireS2(win);
  assert.equal(shown.length, 1, "one toast shown: " + JSON.stringify(shown));
  assert.equal(shown[0].text, "jev-line");
  assert.equal(shown[0].bar, false, "the plain info toast (no count bar, not the row/float)");
  assert.equal(typeof shown[0].at, "function");
  assert.equal(shown[0].at(), anchorEl, "the toast anchors on #q");
  assert.deepEqual(said, [], "the duck say seat stays empty");
  const lines = j.state().lines.join("\n");
  assert.match(lines, /jev {2}nudge S2 say/, "the old fired line is kept");
  assert.match(lines, /out {2}toast/, "one out toast line: " + lines);
}

/* OFF (?jevtoast=0): the old path runs — say seat fires, no toast, no out line */
{
  const { win, shown } = load({ search: "?jevtoast=0" });
  const { j, said } = fireS2(win);
  assert.deepEqual(said, [["jev-line", "S2"]], "the old say seat runs");
  assert.equal(shown.length, 0, "no toast");
  const lines = j.state().lines.join("\n");
  assert.match(lines, /jev {2}nudge S2 say/, "the old fired line is kept");
  assert.doesNotMatch(lines, /out {2}toast/, "no out toast line when off");
}

console.log("jev-out smoke: PASS");
