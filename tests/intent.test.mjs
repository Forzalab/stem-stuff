// intent.js (Jev J1 + J2): the event-line log, the F / S2 / S5 / S7 rule counters, and "flag off = nothing happens".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SRC = readFileSync(new URL("../client/cluck/jev_nudges/intent.js", import.meta.url), "utf8");

/* a fake browser: search = location.search, store = localStorage, tele = window.__stemTelemetry (or none) */
function load({ search = "", store = {}, tele } = {}) {
  const listeners = [], handlers = [], timers = [], calls = [], args = [];
  const win = {
    location: { search }, navigator: {}, URLSearchParams, performance: { now: () => 0 },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    document: { hidden: false, addEventListener: (t, f) => { listeners.push(t); handlers.push(f); } },
    setInterval: f => timers.push(f),
    stemT: (n, p) => { calls.push(n); args.push(p); },
  };
  if (tele) win.__stemTelemetry = tele;
  win.window = win;
  vm.runInNewContext(SRC, win);
  return { win, store, listeners, handlers, timers, calls, args };
}
/* one session on a fake clock: s(x) moves the clock to x seconds */
function session(hist, o) {
  let t = 0;
  const j = load().win.__stemJev.create(() => t, hist, o);
  j.at = x => { t = x * 1000; return j; };
  const st = j.state; j.state = () => JSON.parse(JSON.stringify(st()));   // out of the vm realm, so deepEqual compares plain values
  return j;
}
/* the why of the newest hit of one state (J5 added S6 / Q, which can land on the same tick or pick and take state().last) */
const why = (j, st) => j.state().lines.filter(l => l.includes("  jev  " + st + " ")).at(-1)?.split("  jev  " + st + " ")[1];

test("on by default (art. 11, no flag): stemT wrapped, listeners + timer set, stemJev live; ?jev=0 = off on this device", () => {
  const on = load();
  assert.equal(typeof on.win.stemJev, "function");
  assert.deepEqual(on.listeners.sort(), ["copy", "input", "keydown", "pointerdown", "visibilitychange", "wheel"]);
  assert.equal(on.timers.length, 1);
  on.win.stemT("q_open", { code: "A1" });
  assert.deepEqual(on.calls, ["q_open"], "the old stemT still runs");
  const off = load({ search: "?jev=0" });
  assert.equal(off.store["stem-jev"], "0", "remembered");
  assert.equal(off.win.stemJev, undefined); assert.equal(off.listeners.length, 0); assert.equal(off.timers.length, 0);
  assert.ok(off.win.__stemJev.create);
  assert.equal(load({ store: off.store }).win.stemJev, undefined, "still off on the next visit");
  const back = load({ search: "?jev=1", store: off.store });
  assert.equal(back.store["stem-jev"], undefined, "?jev=1 clears the opt-out");
  assert.equal(typeof back.win.stemJev, "function");
});

test("stem-t-off / DNT / GPC keep it off (telemetry.js's own gates), even with ?jev=1", () => {
  const tele = (nav, ls) => ({ optedOut: () => !!(nav.doNotTrack === "1" || nav.globalPrivacyControl), userOff: () => ls["stem-t-off"] === "1" });
  for (const [nav, store] of [[{ doNotTrack: "1" }, {}], [{ globalPrivacyControl: true }, {}], [{}, { "stem-t-off": "1" }]]) {
    assert.equal(load({ search: "?jev=1", store, tele: tele(nav, store) }).win.stemJev, undefined, JSON.stringify([nav, store]));
  }
  assert.equal(typeof load({ tele: tele({}, {}) }).win.stemJev, "function", "no opt-out: on");
});

test("jev_item: one event per ended item at the next q_open, the open item's lines so far on a tab hide, the rest later; shape { sid, i, code, lines }", () => {
  let t = 0;
  const L = load(); L.win.performance.now = () => t;
  const items = () => L.calls.map((n, k) => [n, L.args[k]]).filter(([n]) => n === "jev_item").map(([, p]) => JSON.parse(JSON.stringify(p)));
  L.win.stemT("q_open", { code: "A", type: "mc" });
  t = 9000; L.win.stemT("pick", { code: "A", choice: "B", verdict: "wrong", tries_left: 2, error: "sign" });
  assert.equal(items().length, 0, "nothing while the item is open");
  t = 20000; L.win.stemT("q_open", { code: "B", type: "mc" });
  const [a] = items();
  assert.deepEqual(Object.keys(a).sort(), ["cls", "code", "i", "lines", "n_dec", "n_pick120", "n_seen", "sid"]);
  assert.equal(a.cls, "-", "cls carries take()'s normalized value");
  assert.deepEqual([a.n_dec, a.n_seen, a.n_pick120], [0, 0, 0], "J11: A's S6 roll is held by the miss cap (no roll, no dec) and nothing fires");
  assert.match(a.sid, /^s[a-z0-9]+$/); assert.equal(a.i, 1); assert.equal(a.code, "A");
  assert.deepEqual(a.lines.filter(l => !/  jev  nudge S6 /.test(l) && !/  dec  /.test(l) && !/  out  a=/.test(l)), ["+0.0  q_open  A mc", "+9.0  pick  B wrong tries_left=2 err=sign", "+9.0  tree  wrong d=1 read=slip fam=sign", "+9.0  jev  S6 wrong=1"], "raw here: telemetry.js strips err= / fam= (telemetry.test.mjs)");
  const hide = L.listeners.indexOf("visibilitychange");
  assert.ok(hide >= 0);
  t = 25000; L.win.document.hidden = true; L.handlers[hide]();
  assert.deepEqual(items()[1], { sid: a.sid, i: 2, code: "B", lines: ["+0.0  q_open  B mc"], n_dec: 0, n_seen: 0, n_pick120: 0, cls: "-" }, "hide: the open item so far");
  t = 40000; L.win.document.hidden = false; L.handlers[hide]();
  L.win.stemT("_copy"); L.win.stemT("q_open", { code: "C", type: "mc" });
  assert.deepEqual(items()[2].lines, ["+20.0  away  15s via=hide", "+20.0  copy  stem"], "only what was not sent yet; never the copied text");
  assert.equal(items().length, 3);
});

test("lines: +SS.s  kind  args, reset per item, capped at 40, no typed text", () => {
  const j = session();
  j.at(10).ev("q_open", { code: "P2X-14", type: "mc" });
  j.at(19.9).ev("pick", { choice: "B", verdict: "wrong", tries_left: 2 });
  assert.deepEqual(j.state().lines.filter(l => !/  jev  nudge S6 /.test(l) && !/  dec  /.test(l) && !/  out  a=/.test(l)), ["+0.0  q_open  P2X-14 mc", "+9.9  pick  B wrong tries_left=2", "+9.9  tree  wrong d=1 read=slip fam=any", "+9.9  jev  S6 wrong=1"]);   // W96: S6 at 1 wrong
  for (let i = 0; i < 50; i++) j.at(30 + i * 6).input();
  assert.equal(j.state().lines.length, 40);
  j.at(500).ev("q_open", { code: "P2X-15", type: "mc" });
  assert.deepEqual(j.state().lines, ["+0.0  q_open  P2X-15 mc"]);
});

test("F: right, no wrong, < 80 s, no Cluck → run grows; a slow, wrong or helped item ends it", () => {
  const j = session();
  j.at(0).ev("q_open", { code: "A" }); j.at(20).ev("pick", { choice: "A", verdict: "correct" });
  j.at(30).ev("q_open", { code: "B" });
  assert.equal(j.state().flowRun, 1); assert.equal(j.state().last.state, "F");
  j.at(40).ev("pick", { choice: "C", verdict: "correct" });
  j.at(50).ev("q_open", { code: "C" });
  assert.equal(j.state().flowRun, 2); assert.equal(j.state().counts.F, 2);
  j.at(150).ev("pick", { choice: "D", verdict: "correct" });                     // 100 s: too slow
  j.at(160).ev("q_open", { code: "D" });
  assert.equal(j.state().flowRun, 0);
  j.at(165).ev("pick", { choice: "A", verdict: "wrong" }); j.at(200).ev("pick", { choice: "B", verdict: "correct" });
  j.at(210).ev("q_open", { code: "E" });
  assert.equal(j.state().flowRun, 0, "a wrong pick on the item");
  j.at(220).ev("cluck_open", { tab: "ask" }); j.at(230).ev("pick", { choice: "B", verdict: "correct" });
  j.at(240).ev("q_open", { code: "F" });
  assert.equal(j.state().flowRun, 0, "Cluck opened by hand");
  j.at(242).ev("cluck_open", { auto: true }); j.at(250).ev("pick", { choice: "B", verdict: "correct" });
  j.at(260).ev("q_open", { code: "G" });
  assert.equal(j.state().flowRun, 1, "the desktop auto-open is not help");
  j.at(270).ev("q_open", { code: "H" });
  assert.equal(j.state().flowRun, 0, "skipped with no pick");
});

test("F: the same item re-rendered is not a new item", () => {
  const j = session();
  j.at(0).ev("q_open", { code: "A" }); j.at(5).ev("pick", { choice: "A", verdict: "correct" });
  j.at(6).ev("q_open", { code: "A" });
  assert.equal(j.state().flowRun, 0);
  assert.equal(j.state().lines.length, 2);
});

test("S2: no input past 45 s (no history; W96 80→45) → depth 1, then 2; input or a pick resets; hidden never counts; a long hide counts on return", () => {
  const j = session();
  j.at(0).ev("q_open", { code: "A" });
  j.at(44).tick(); assert.equal(j.state().counts.S2, 0);
  j.at(46).tick(); assert.equal(why(j, "S2"), "depth=1 p75=45s");
  j.at(50).tick(); assert.equal(j.state().counts.S2, 1, "once per depth");
  j.at(91).tick(); assert.equal(why(j, "S2"), "depth=2 p75=45s");
  j.at(100).input();
  assert.ok(j.state().lines.includes("+100.0  pause  100s"));
  j.at(144).tick(); assert.equal(j.state().counts.S2, 2);
  j.at(146).tick(); assert.equal(j.state().counts.S2, 3);
  j.at(150).vis(true); j.at(900).tick(); assert.equal(j.state().counts.S2, 3, "hidden");
  j.at(901).vis(false); assert.equal(why(j, "S2"), "depth=17 p75=45s", "W96: a hide >= AWAY_STALL_S counts toward S2 at the return");
  j.at(905).input(); j.at(910).vis(true); j.at(920).vis(false); j.at(960).tick();
  assert.equal(j.state().counts.S2, 4, "a short hide (10 s) = a fresh step");
  assert.equal(j.state().last.action, "hint_offer");
});

test("S2: p75 of this item's past steps once there are 4; picks feed the history (pick → pick, not input → pick)", () => {
  const { p75 } = load().win.__stemJev;
  assert.equal(p75([10, 20, 30]), 45);
  assert.equal(p75([10, 20, 30, 40]), 30);
  assert.equal(p75([40, 10, 30, 20, 50, 60, 70, 80]), 60);
  const hist = { A: [30, 10, 20, 20] };
  const j = session(hist);
  j.at(0).ev("q_open", { code: "A" });
  j.at(19).tick(); assert.equal(j.state().counts.S2, 0);
  j.at(21).tick(); assert.equal(why(j, "S2"), "depth=1 p75=20s");
  j.at(29).input(); j.at(30).ev("pick", { choice: "B", verdict: "wrong" });
  assert.equal(hist.A.at(-1), 30);
  for (let i = 0; i < 30; i++) j.at(40 + i).ev("pick", { verdict: "wrong" });
  assert.equal(hist.A.length, 20, "capped");
});

test("S5: fast pick that repeats a choice, or 2 fast picks in a row; one fast pick alone is fine", () => {
  const j = session();
  j.at(0).ev("q_open", { code: "A" });
  j.at(3).ev("pick", { choice: "A", verdict: "wrong" });
  assert.equal(j.state().counts.S5, 0);
  j.at(9).ev("pick", { choice: "B", verdict: "wrong" });                          // 6 s after an error: fast x2
  assert.equal(why(j, "S5"), "fast x2");
  j.at(30).ev("pick", { choice: "C", verdict: "wrong" });                         // slow: run resets
  j.at(35).ev("pick", { choice: "C", verdict: "wrong" });                         // fast + repeat
  assert.equal(why(j, "S5"), "repeat C");
  assert.equal(j.state().counts.S5, 2);
  assert.equal(j.state().last.action, "slow_cue");
  j.at(60).ev("q_open", { code: "B" }); j.at(70).ev("pick", { choice: "A", verdict: "correct" });
  assert.equal(j.state().counts.S5, 2, "10 s after load, no error: not fast");
});

test("S7: Cluck opened by hand < 5 s after the item opened; auto and later opens don't count", () => {
  const j = session();
  j.at(0).ev("q_open", { code: "A" }); j.at(2).ev("cluck_open", { auto: true }); j.at(3).ev("cluck_open", { tab: "ask" });
  assert.equal(j.state().counts.S7, 1); assert.equal(j.state().last.action, "predict_first");
  j.at(10).ev("q_open", { code: "B" }); j.at(16).ev("cluck_open", { tab: "ask" });
  assert.equal(j.state().counts.S7, 1);
  assert.deepEqual(j.state().lines.slice(-1), ["+6.0  cluck  open ask"]);
});

test("pending verdicts and events before any q_open are ignored", () => {
  const j = session();
  j.at(1).ev("pick", { verdict: "correct" }); j.at(1).ev("cluck_open", {}); j.at(1).tick(); j.at(1).input();
  assert.deepEqual(j.state().counts, { F: 0, S2: 0, S5: 0, S6: 0, S7: 0, Q: 0 });
  j.at(2).ev("q_open", { code: "A" }); j.at(3).ev("pick", { verdict: "pending" });
  assert.equal(j.state().lines.length, 1);
});

/* ---- J6 streak signals: log lines only (memory ring, ?jev=1), nothing new to PostHog ---- */
test("away: back after >= 5 s logs `away <s>s via=hide|blur`; shorter logs nothing; hide/show keep a fresh step", () => {
  const j = session();
  j.at(0).ev("q_open", { code: "A" });
  j.at(10).vis(true); j.at(14.9).vis(false);
  assert.deepEqual(j.state().lines, ["+0.0  q_open  A ?"], "4.9 s: no line");
  j.at(20).vis(true); j.at(32.4).vis(false);
  assert.equal(j.state().lines.at(-1), "+32.4  away  12s via=hide");
  j.at(40).away("blur", true); j.at(44.9).away("blur", false);
  assert.equal(j.state().lines.length, 2, "blur < 5 s: nothing");
  j.at(50).away("blur", true); j.at(75).away("blur", false);
  assert.equal(j.state().lines.at(-1), "+75.0  away  25s via=blur");
  j.at(80).away("blur", false); assert.equal(j.state().lines.length, 3, "a focus with no episode: nothing");
  j.at(90).tick(); assert.equal(j.state().counts.S2, 0, "back from away: a fresh step");
});

test("away: blur then hide is ONE episode from the blur (via=hide); a focus while hidden is not the return", () => {
  const j = session();
  j.at(0).ev("q_open", { code: "A" });
  j.at(10).away("blur", true); j.at(13).vis(true); j.at(14).away("blur", false); j.at(30).vis(false);
  const aw = j.state().lines.filter(l => l.includes("  away  "));
  assert.deepEqual(aw, ["+30.0  away  20s via=hide"]);
  j.at(40).vis(true); j.at(41).away("blur", true); j.at(50).vis(false);   // hide first, a late blur inside it
  assert.deepEqual(j.state().lines.filter(l => l.includes("  away  ")).at(-1), "+50.0  away  10s via=hide");
  assert.equal(j.state().lines.filter(l => l.includes("  away  ")).length, 2);
});

test("away: before any q_open nothing is logged and nothing throws", () => {
  const j = session();
  j.at(0).away("blur", true); j.at(20).away("blur", false); j.vis(true); j.at(30).vis(false);
  assert.equal(j.state().lines.length, 0);
});

test("q_open w= ch= from o.size; a missing size (or a half one) leaves the field out; a throwing size is ignored", () => {
  const sizes = { A: { w: 31, ch: 4 }, B: { w: 12 }, C: { ch: 5 }, D: null };
  const j = session({}, { size: c => { if (c === "E") throw new Error("x"); return sizes[c]; } });
  const open = c => { j.at(0).ev("q_open", { code: c, type: "mc" }); return j.state().lines[0]; };
  assert.equal(open("A"), "+0.0  q_open  A mc w=31 ch=4");
  assert.equal(open("B"), "+0.0  q_open  B mc w=12");
  assert.equal(open("C"), "+0.0  q_open  C mc ch=5");
  assert.equal(open("D"), "+0.0  q_open  D mc");
  assert.equal(open("E"), "+0.0  q_open  E mc");
  const k = session();   // no o.size at all
  k.at(0).ev("q_open", { code: "A", type: "mc" });
  assert.equal(k.state().lines[0], "+0.0  q_open  A mc");
});

test("_xmark logs `xmark <choice>`; _copy logs `copy stem`; neither is a pick / input / help", () => {
  const j = session();
  j.at(0).ev("_xmark", { choice: "b" });
  assert.equal(j.state().lines.length, 0, "before q_open: ignored");
  j.at(0).ev("q_open", { code: "A", type: "mc" });
  j.at(7).ev("_xmark", { choice: "b" }); j.at(8).ev("_xmark", {}); j.at(9).ev("_copy");
  assert.deepEqual(j.state().lines.slice(1), ["+7.0  xmark  b", "+8.0  xmark  -", "+9.0  copy  stem"]);
  assert.equal(j.state().counts.S5, 0); assert.equal(j.state().last, null);
});

test("wrapper: every stemT name is forwarded untouched (_ask / _tok / _xmark too), props never grow", () => {
  const { win, calls, args } = load({ search: "?jev=1" });
  const qo = { code: "A", type: "mc" };
  win.stemT("q_open", qo); win.stemT("_ask"); win.stemT("_tok"); win.stemT("_xmark", { choice: "b" });
  assert.deepEqual(calls, ["q_open", "_ask", "_tok", "_xmark"]);
  assert.deepEqual([...Object.keys(args[0])], ["code", "type"], "q_open props reach telemetry as the app sent them: no w / ch");
  assert.deepEqual({ ...args[3] }, { choice: "b" });
  assert.deepEqual([...win.stemJev().lines], ["+0.0  q_open  A mc", "+0.0  xmark  b"]);
});

test("a window blur pauses S2; a blur >= 5 s gives a fresh step on focus, a shorter one only pauses; >= AWAY_STALL_S counts (W96)", () => {
  const j = session();
  j.at(0).ev("q_open", { code: "A" });
  j.at(40).away("blur", true); j.at(55).tick();
  assert.equal(j.state().counts.S2, 0, "no impasse while blurred (45 s p75 passed)");
  j.at(60).away("blur", false);
  assert.ok(j.state().lines.includes("+60.0  away  20s via=blur"));
  j.at(100).tick(); assert.equal(j.state().counts.S2, 0, "a 20 s focus = a fresh step (40 s in)");
  j.at(106).tick(); assert.equal(why(j, "S2"), "depth=1 p75=45s", "and it counts from the focus");
  const k = session();
  k.at(0).ev("q_open", { code: "A" });
  k.at(40).away("blur", true); k.at(43).away("blur", false); k.at(44.5).tick();
  assert.equal(k.state().counts.S2, 0, "a 3 s blur: nothing logged, no reset");
  k.at(46).tick(); assert.equal(why(k, "S2"), "depth=1 p75=45s", "the step was not reset: 46 s since the last input");
  const m = session();
  m.at(0).ev("q_open", { code: "A" });
  m.at(30).away("blur", true); m.at(35).vis(true); m.at(45).tick(); assert.equal(m.state().counts.S2, 0, "blur then hide: paused");
  m.at(50).vis(false); m.at(90).tick(); assert.equal(m.state().counts.S2, 0, "a 20 s episode's return is still a fresh step");
  m.at(96).tick(); assert.equal(m.state().counts.S2, 1);
  const l = session();
  l.at(0).ev("q_open", { code: "A" });
  l.at(70).away("blur", true); l.at(200).tick(); assert.equal(l.state().counts.S2, 0, "paused while away");
  l.at(240).away("blur", false); assert.equal(why(l, "S2"), "depth=5 p75=45s", "a 170 s blur counts on focus: 240 s since the last input");
});

test("any input ends a blur (a missed focus can't pause S2 for good); input during a hide changes nothing", () => {
  const j = session();
  j.at(0).ev("q_open", { code: "A" });
  j.at(10).away("blur", true); j.at(100).input("pointerdown");
  assert.ok(j.state().lines.includes("+100.0  away  90s via=blur"), "a long blur still logs its away line");
  assert.equal(why(j, "S2"), "depth=2 p75=45s", "W96: a 90 s blur counts toward S2, checked before the input resets it");
  assert.ok(j.state().lines.includes("+100.0  pause  100s"), "no input for 100 s: the pause line is honest");
  j.at(140).tick(); assert.equal(j.state().counts.S2, 1, "a fresh step from the input");
  j.at(146).tick(); assert.equal(why(j, "S2"), "depth=1 p75=45s", "S2 counts again");
  const k = session();
  k.at(0).ev("q_open", { code: "A" });
  k.at(10).away("blur", true); k.at(12).input("wheel"); k.at(13).away("blur", false);
  assert.ok(!k.state().lines.some(l => l.includes("  away  ")), "a short blur ended by input: no away line");
  const h = session();
  h.at(0).ev("q_open", { code: "A" });
  h.at(10).away("blur", true); h.at(20).vis(true); h.at(30).input("pointerdown"); h.at(200).tick();
  assert.equal(h.state().counts.S2, 0, "still hidden");
  h.at(210).vis(false);
  assert.ok(h.state().lines.includes("+210.0  away  200s via=hide"), "the hide ends only with the show");
  const g = session();
  g.at(0).ev("q_open", { code: "A" }); g.at(5).vis(true); g.at(15).input("keydown"); g.at(20).vis(false);
  assert.ok(g.state().lines.includes("+20.0  away  15s via=hide"));
});

/* ---- the spot gate (SLIP_TIE): spotOk = (a) improving AND (b) nearly there; every edge of SPOT ---- */
const SP = load().win.__stemJev, spotOk = st => ({ ...SP.spotOk(st) });
const its = s => [...s].map(c => ({ ok: c === "1", gap: 10 }));            // "0111" = first try wrong, right, right, right
const good = (o = {}) => ({ items: its("0111"), wrong: 1, left: 1, s5: false, help: false, since: 10, ...o });

test("spotOk: the SPOT consts (one object), and ok at the improving + nearly-there default", () => {
  assert.deepEqual({ ...SP.SPOT }, { MIN_N: 4, WIN: 3, IMP: 0, WRONG: 1, FAST_S: 8 });
  assert.deepEqual(spotOk(good()), { ok: true, why: "spot=ok imp=0.33>0.00 n=4 d=1" });
  assert.deepEqual(spotOk(good({ items: its("000111") })), { ok: true, why: "spot=ok imp=1.00>0.00 n=6 d=1" });
});

test("spotOk (a) improving: MIN_N items, last WIN's first-try rate > first WIN's, no S5, no help", () => {
  assert.deepEqual(spotOk(good({ items: its("011") })), { ok: false, why: "spot=hold why=cold n=3" }, "3 < MIN_N");
  assert.deepEqual(spotOk(good({ items: its("1111") })), { ok: false, why: "spot=hold why=flat imp=0.00<=0.00 n=4" }, "equal = no improvement");
  assert.deepEqual(spotOk(good({ items: its("1110") })), { ok: false, why: "spot=hold why=flat imp=-0.33<=0.00 n=4" });
  assert.equal(spotOk(good({ s5: true })).why, "spot=hold why=s5 n=4");
  assert.equal(spotOk(good({ help: true })).why, "spot=hold why=help n=4");
});

test("spotOk (b) nearly there: the first wrong only, a try left, not a fast guess (since >= FAST_S)", () => {
  assert.equal(spotOk(good({ wrong: 2 })).why, "spot=hold why=try n=4 d=2");
  assert.equal(spotOk(good({ wrong: 0 })).why, "spot=hold why=try n=4 d=0");
  assert.equal(spotOk(good({ left: 0 })).why, "spot=hold why=last n=4 d=1");
  assert.equal(spotOk(good({ since: 7.9 })).why, "spot=hold why=fast n=4 since=7.9");
  assert.equal(spotOk(good({ since: 8 })).ok, true, "FAST_S itself is not fast");
  assert.equal(spotOk(good({ since: null })).ok, false);
});

test("spotOk: off / nothing → false", () => {
  assert.deepEqual(spotOk(good({ off: true })), { ok: false, why: "spot=hold why=off" });
  assert.equal(spotOk(null).ok, false);
});

/* a session: finished items by pattern ("1" = right first try, "0" = wrong at +10 s then right), then item X and a wrong pick at +wrongAt */
function spotRun(p, wrongAt = 20) {
  const j = session();
  let t = 0;
  [...p].forEach((c, i) => {
    j.at(t).ev("q_open", { code: "I" + i });
    if (c === "0") j.at(t + 10).ev("pick", { choice: "a", verdict: "wrong", tries_left: 1, error: "sign" });
    j.at(t + 20).ev("pick", { choice: "b", verdict: "correct" });
    t += 30;
  });
  j.at(t).ev("q_open", { code: "X" });
  j.at(t + wrongAt).ev("pick", { choice: "a", verdict: "wrong", tries_left: 1, error: "sign" });
  return j;
}
test("session spot(): asks about the current item after its pick; one 'jev  spot=' line, never err= / fam=", () => {
  const j = spotRun("00111");
  assert.deepEqual({ ...j.spot() }, { ok: true, why: "spot=ok imp=0.67>0.00 n=5 d=1" });
  const l = j.state().lines.filter(x => x.includes("  jev  spot="));
  assert.deepEqual(l, ["+20.0  jev  spot=ok imp=0.67>0.00 n=5 d=1"]);
  assert.ok(!/ (err|fam)=/.test(l[0]));
  assert.deepEqual({ ...spotRun("11").spot() }, { ok: false, why: "spot=hold why=cold n=2" }, "a cold session: the plain hint");
});
test("session spot(): a fast first wrong (< FAST_S after q_open) → hold; a second wrong → hold; Cluck by hand → hold", () => {
  assert.equal(spotRun("00111", 6).spot().why, "spot=hold why=fast n=5 since=6.0");
  const j = spotRun("00111");
  j.at(200).ev("pick", { choice: "c", verdict: "wrong", tries_left: 0 });
  assert.equal(j.spot().why, "spot=hold why=try n=5 d=2");
  const k = spotRun("00111"); k.at(171).ev("cluck_open", { tab: "chat" });
  assert.equal(k.spot().why, "spot=hold why=help n=5");
  const s = spotRun("00111", 2); s.at(153).ev("pick", { choice: "a", verdict: "wrong", tries_left: 0 });
  assert.match(s.spot().why, /^spot=hold why=s5 /, "a fast repeat pick = S5");
});
test("?jev=0 / DNT / stem-t-off: no stemJev.spot → the page shows the plain hint; on: stemJev.spot is the seam", () => {
  const on = load();
  assert.equal(typeof on.win.stemJev.spot, "function");
  on.win.stemT("q_open", { code: "A" }); on.win.stemT("pick", { code: "A", verdict: "wrong", tries_left: 1 });
  assert.equal(on.win.stemJev.spot().ok, false, "a cold session");
  const tele = (nav, ls) => ({ optedOut: () => nav.doNotTrack === "1", userOff: () => ls["stem-t-off"] === "1" });
  const offs = [load({ search: "?jev=0" }), load({ tele: tele({ doNotTrack: "1" }, {}) }), load({ store: { "stem-t-off": "1" }, tele: tele({}, { "stem-t-off": "1" }) })];
  for (const L of offs) { assert.equal(L.win.stemJev, undefined); assert.equal(L.win.stemJev?.spot?.()?.ok === true, false); }
});

/* ---- W96 (todo 96, TONY-DECISIONS #40: "make jev much more dynamic") ---- */
const W96 = load().win.__stemJev;
const SEENL = (() => { const w = {}; w.window = w; vm.runInNewContext(readFileSync(new URL("../client/resources/texts/seen-lines.js", import.meta.url), "utf8"), w); return w.__stemSeenLines; })();
const lowRoll = () => 0;                                                // every roll at its lowest: the old QUIET roll always says quiet

test("W96 (a) comeback: a right pick after >= 1 miss on the item always shows (no QUIET roll), even when every roll is low", () => {
  const j = session({}, { on: [], seenLines: SEENL, rand: lowRoll });
  j.at(0).ev("q_open", { code: "A" });
  j.at(10).ev("pick", { choice: "A", verdict: "wrong", error: "sign" });
  const r = j.at(30).ev("pick", { choice: "B", verdict: "correct" });
  assert.ok(r && r.kind, "a comeback is seen: " + JSON.stringify(j.state().lines));
  assert.ok(!j.state().lines.some(l => / seen .* quiet/.test(l)));
});

test("W96 (a) comeback: typing the answer (a key < TYPING_S before the pick) does not hide it; Cluck asked = a nod (no credit words); a lucky fix and S5 stay silent", () => {
  const j = session({}, { on: [], seenLines: SEENL, rand: lowRoll });
  j.at(0).ev("q_open", { code: "A" });
  j.at(10).ev("pick", { choice: "A", verdict: "wrong" });
  j.at(29).input("keydown");
  assert.ok(j.at(30).ev("pick", { choice: "B", verdict: "correct" })?.kind, "a typed num answer still gets its comeback");
  j.at(200).ev("q_open", { code: "B" });
  j.at(210).ev("pick", { choice: "A", verdict: "wrong" });
  j.at(215).ev("cluck_open", { tab: "explain" });
  const h = j.at(240).ev("pick", { choice: "B", verdict: "correct" });
  assert.equal(h && h.kind, "nod", "help: a nod, never a credit line");
  j.at(400).ev("q_open", { code: "C" });
  j.at(410).ev("pick", { choice: "A", verdict: "wrong" });
  assert.equal(j.at(414).ev("pick", { choice: "B", verdict: "correct" }), null, "a fix 4 s after the miss = lucky: silent");
});

test("W96 (a) comeback keeps the caps: 1 seen per item, SEEN.MAX per session; a nudge on the item does not eat the comeback", () => {
  const j = session({}, { on: ["S6"], seenLines: SEENL, rand: lowRoll, lines: { S6: ["x"] }, say: () => true });
  const got = [];
  for (let k = 0; k < 5; k++) {
    const t0 = k * 300;
    j.at(t0).ev("q_open", { code: "I" + k });
    j.at(t0 + 10).ev("pick", { choice: "A", verdict: "wrong" });
    j.at(t0 + 15).nudgeEnd(true);
    got.push(!!j.at(t0 + 40).ev("pick", { choice: "B", verdict: "correct" }));
  }
  assert.deepEqual(got, [true, true, true, false, false], "MAX = " + W96.SEEN.MAX + " per session");
});

test("W96 (b) away >= AWAY_STALL_S counts toward S2 depth on return (it used to give a fresh step); a short away still does", () => {
  const j = session({}, { on: [] });
  j.at(0).ev("q_open", { code: "A" });
  j.at(10).vis(true); j.at(10 + W96.AWAY_STALL_S + 80).vis(false);
  assert.ok(why(j, "S2"), "a long away = stall depth on return: " + JSON.stringify(j.state().lines));
  const k = session({}, { on: [] });
  k.at(0).ev("q_open", { code: "A" });
  k.at(30).vis(true); k.at(30 + W96.AWAY_STALL_S - 5).vis(false); k.tick();
  assert.equal(why(k, "S2"), undefined, "a shorter away = a fresh step");
  const b = session({}, { on: [] });                                     // a window blur the same way
  b.at(0).ev("q_open", { code: "A" });
  b.at(5).away("blur", true); b.at(5 + W96.AWAY_STALL_S + 90).away("blur", false);
  assert.ok(why(b, "S2"), "blur too");
});

test("W96 (b) the long-away S2 lands before the first input on return can reset it, and may draw the S2 nudge", () => {
  const said = [];
  const j = session({}, { on: ["S2"], rand: lowRoll, lines: { S2: ["s2"] }, say: (l, st) => { said.push(st); return true; } });
  j.at(0).ev("q_open", { code: "A" });
  j.at(20).vis(true); j.at(300).vis(false);
  assert.deepEqual(said, [], "J3: no nudge at the instant of return (BACK_QUIET_S)");
  j.at(301).input("pointerdown"); j.at(305).tick();
  assert.deepEqual(said, [], "still in the quiet window / a fresh step from the input");
  j.at(395).tick();
  assert.deepEqual(said, ["S2"], "depth 2 again after the input, quiet long past: the nudge may go");
});

test("W96 (c) thresholds: S6 at 1 wrong pick (S6_WRONG 2→1); S2 fallback 80→45 s; GAP_S 180→90 s", () => {
  assert.equal(W96.S6_WRONG, 1); assert.equal(W96.p75([]), 45); assert.equal(W96.NUDGE.GAP_S, 90);
  const j = session({}, { on: [] });
  j.at(0).ev("q_open", { code: "A" }); j.at(10).ev("pick", { choice: "A", verdict: "wrong" });
  assert.equal(why(j, "S6"), "wrong=1");
  const k = session({}, { on: [] });
  k.at(0).ev("q_open", { code: "A" }); k.at(46).tick();
  assert.equal(why(k, "S2"), "depth=1 p75=45s");
});

test("W96 (d) stemWords: a P3X-shaped item (md = an array of lines, a graph block, no top-level string md) counts its real stem", () => {
  const p3x = { code: "PHYS_Y2V", type: "num", body: [
    { type: "text", md: ["A water molecule has two hydrogen atoms.", "", "Given:", "- $r = 0.094$ nm"] },
    { type: "graph", kind: "scene", alt: "O at the origin.", marks: [] }] };
  assert.equal(W96.stemWords(p3x), 7 + 1 + 5, "array md counted (whitespace words, as before), graph alt not");
  assert.equal(W96.stemWords({ body: [{ type: "text", md: "one two three" }] }), 3, "a string md as before");
  assert.equal(W96.stemWords({ body: [{ type: "text", md: "Shared givens here" }], parts: [{ prompt: "Find x" }, { prompt: ["Then", "find y"] }] }), 3 + 2 + 3, "multi prompts are stem too");
  assert.equal(W96.stemWords({}), 0); assert.equal(W96.stemWords(null), 0);
});

test("W96 (d) the page's size(): a P3X bank item opens with its real w= (was w=0)", () => {
  const { win, args } = load();
  win.stemBank = { get: c => c === "PHYS_Y2V" ? { type: "num", body: [{ type: "text", md: ["Both H atoms are below O.", "The origin is at O."] }] } : null };
  win.stemT("q_open", { code: "PHYS_Y2V", type: "num" });
  assert.ok(win.stemJev().lines[0].endsWith("PHYS_Y2V num w=11"), win.stemJev().lines[0]);
  assert.ok(args.length >= 1);
});

test("W96 r2: no nudge in the MISS_S right after a wrong pick (the page's own miss duck rises then: cluck-rise 393x659 cl-cta x ck-peek); it may go on a later tick", () => {
  const said = [];
  const j = session({}, { on: ["S6"], rand: lowRoll, lines: { S6: ["x"] }, say: (l, st) => { said.push(st); return true; } });
  j.at(0).ev("q_open", { code: "A" });
  j.at(10).ev("pick", { choice: "A", verdict: "wrong" });
  assert.deepEqual(said, [], "not on the miss itself");
  j.at(10 + W96.NUDGE.MISS_S - 0.5).tick(); assert.deepEqual(said, [], "still inside MISS_S");
  j.at(10 + W96.NUDGE.MISS_S).tick(); assert.deepEqual(said, ["S6"], "after it: the roll was held, not spent");
});

/* help_modal (Tony Nov 5, lockhelp.js): Jev's "Let me help you with that!" action. W2 v2: a trigger rolls ONLY while help avoidance (HA) or nag dismiss (ND) is live
   (HELP_SCN), p .95 both / .8 one / lock .95; caps are checked BEFORE the roll */
function helper(roll = 0.1, hist, extra) {
  const shows = [], tel = [];
  let r = roll;
  const j = session(hist, { helpShow: i => shows.push({ ...i }), helpTel: (ph, p) => tel.push({ phase: ph, ...p }), helpRand: () => r, ...extra });
  j.shows = shows; j.tel = tel; j.roll = v => { r = v; };
  const open = (code, o = {}) => j.ev("q_open", { code, type: "mc", mode: "sugar", tries: 2, ...o });
  j.open = open;
  return j;
}
const JL = (j, re) => j.state().lines.filter(l => re.test(l));
/* HA established: one finished item with 2 wrong submits and no help (a 3-try item, so the modal itself stays out of it), ending at t=10 s */
function ha(j) {
  j.at(0); j.open("HA0", { tries: 3 });
  j.at(5).ev("pick", { choice: "b", verdict: "wrong", tries_left: 2 }); j.at(9).ev("pick", { choice: "c", verdict: "wrong", tries_left: 1 });
  j.tel.length = 0; j.shows.length = 0;
}
/* ND established: two idle nudges (S2 peeks, no wrong submits so HA stays out) put away without a tap, on two diet items (the modal holds on mode),
   the first ending at t=100 s, the last at t=ND_END s */
const ND_END = 400;
function nd(j) {
  j.at(0); j.open("ND0", { mode: "diet" }); j.at(100).tick(); j.nudgeEnd(false);
  j.at(300); j.open("ND1", { mode: "diet" }); j.at(ND_END).tick(); j.nudgeEnd(false);
  j.tel.length = 0; j.shows.length = 0;
}
const NUDGER = { on: ["S2"], rand: () => 0, say: () => true, lines: { S2: ["x"] } };
test("help: constants are the spec's (HELP_SCN, HELP_P_BOTH / ONE, gap)", () => {
  const J = load().win.__stemJev;
  assert.deepEqual(JSON.parse(JSON.stringify(J.HELP_SCN)), { HA_WRONG: 2, HA_ITEMS: 3, ND_N: 2, ND_AFTER_S: 120 });
  assert.equal(J.HELP_P_BOTH, 0.95); assert.equal(J.HELP_P_ONE, 0.8);
  assert.equal(J.HELP_GAP_S, 60); assert.equal(J.HELP_GAP_MAX_S, 600);
});
test("help (m): a fresh student's first wrong (S6 live, no HA / ND) holds reason=scn: no modal, the item is not spent", () => {
  const j = helper(); j.at(0); j.open("A1");
  j.at(10).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(j.shows.length, 0);
  assert.deepEqual([j.tel.length, j.tel[0].phase, j.tel[0].reason, j.tel[0].scn, j.tel[0].via], [1, "held", "scn", "none", "s6"]);
  assert.equal(JL(j, /help p=0 via=s6 scn=none held reason=scn/).length, 1);
  j.at(30).ev("pick", { choice: "c", verdict: "wrong", tries_left: 0 });   // the 2nd wrong on the item = HA by itself: the lock now rolls (the item was not spent)
  assert.equal(j.shows.length, 1); assert.deepEqual([j.shows[0].via, j.shows[0].scn, j.shows[0].p], ["lock", "ha", 0.95]);
});
test("help (lock): 2 wrong submits with no help taken = HA on its own, fires at .95; a lock AFTER a hand Cluck open holds reason=scn", () => {
  const j = helper(); j.at(0); j.open("A1");
  j.at(30).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(j.shows.length, 0);
  j.at(40).ev("pick", { choice: "c", verdict: "wrong", tries_left: 0 });
  assert.equal(j.shows.length, 1);
  assert.deepEqual([j.shows[0].via, j.shows[0].p, j.shows[0].roll, j.shows[0].delay, j.shows[0].tries_used, j.shows[0].after_wrong], ["lock", 0.95, 0.1, 600, 2, 2]);
  assert.match(JL(j, /help /).at(-1), /jev {2}help p=0.95 via=lock scn=ha fired/);
  const k = helper(); k.at(0); k.open("A1");
  k.at(20).ev("cluck_open", { tab: "x" });                           // they reached for help
  k.at(30).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 }); k.at(40).ev("pick", { choice: "c", verdict: "wrong", tries_left: 0 });
  assert.equal(k.shows.length, 0); assert.deepEqual([k.tel.at(-1).phase, k.tel.at(-1).reason, k.tel.at(-1).scn, k.tel.at(-1).via], ["held", "scn", "none", "lock"]);
});
test("help (n): HA across items - 1 wrong on the item before + the first wrong here, no Cluck / chip -> S6 fires at p .8 (one scenario)", () => {
  const j = helper(); j.at(0); j.open("A0", { tries: 3 });
  j.at(5).ev("pick", { choice: "b", verdict: "wrong", tries_left: 2 });
  j.at(20); j.open("A1");
  j.at(30).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(j.shows.length, 1); assert.deepEqual([j.shows[0].via, j.shows[0].scn, j.shows[0].p], ["s6", "ha", 0.8]);
  const k = helper(); ha(k); k.at(20); k.open("A1");
  k.at(30).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(k.shows.length, 1); assert.equal(k.shows[0].scn, "ha");
});
test("help (n2): HA looks back HA_ITEMS (3) items only - a wrong 3 items ago does not count", () => {
  const j = helper(); j.at(0); j.open("W0", { tries: 3 }); j.at(5).ev("pick", { choice: "b", verdict: "wrong", tries_left: 2 });
  for (const [t, c] of [[10, "R1"], [20, "R2"], [30, "R3"]]) { j.at(t); j.open(c, { tries: 3 }); }
  j.at(40); j.open("A1");
  j.at(45).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });   // W0 is 4 items back: only A1's own 1 wrong counts
  assert.equal(j.shows.length, 0); assert.equal(j.tel.at(-1).reason, "scn");
});
test("help (o): ND - 2 swatted peeks (no Cluck within 120 s), then an S6 first wrong fires at p .8 scn=nd", () => {
  const j = helper(0.1, undefined, NUDGER); nd(j);
  j.at(ND_END + 100); j.open("A1");
  j.at(ND_END + 110).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(j.shows.length, 1); assert.deepEqual([j.shows[0].via, j.shows[0].scn, j.shows[0].p], ["s6", "nd", 0.8]);
  assert.match(JL(j, /help /).at(-1), /help p=0.8 via=s6 scn=nd fired/);
  const k = helper(0.1, undefined, NUDGER); nd(k);                   // ND + HA = .95
  k.at(ND_END + 100); k.open("A0", { tries: 3 }); k.at(ND_END + 105).ev("pick", { choice: "b", verdict: "wrong", tries_left: 2 });   // HA too: 1 wrong before + 1 here
  k.at(ND_END + 120); k.open("A1"); k.at(ND_END + 130).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(k.shows.length, 1); assert.deepEqual([k.shows[0].scn, k.shows[0].p], ["ha+nd", 0.95]);
});
test("help (o2): ND needs 2 - one swatted peek is not enough; a Cluck open within ND_AFTER_S of a swatted peek rescues it; a tap never counts", () => {
  const one = helper(0.1, undefined, NUDGER);
  one.at(0); one.open("ND0", { mode: "diet" }); one.at(100).tick(); one.nudgeEnd(false);
  one.at(300); one.open("A1"); one.at(310).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(one.shows.length, 0); assert.equal(one.tel.at(-1).scn, "none");
  const resc = helper(0.1, undefined, NUDGER);
  resc.at(0); resc.open("ND0", { mode: "diet" }); resc.at(100).tick(); resc.nudgeEnd(false);
  resc.at(150).ev("cluck_open", { tab: "x" });                       // within 120 s of the swatted peek
  resc.at(300); resc.open("ND1", { mode: "diet" }); resc.at(ND_END).tick(); resc.nudgeEnd(false);
  resc.at(600); resc.open("A1"); resc.at(610).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(resc.shows.length, 0, "ND0 was rescued: 1 swat left"); assert.equal(resc.tel.at(-1).scn, "none");
  const tap = helper(0.1, undefined, NUDGER);
  tap.at(0); tap.open("ND0", { mode: "diet" }); tap.at(100).tick(); tap.nudgeEnd(true);
  assert.equal(tap.state().nudge.taps, 1);
});
test("help (p): HA is blocked by a hand Cluck open on any of the last 3 items -> held reason=scn", () => {
  const j = helper(); j.at(0); j.open("A0", { tries: 3 });
  j.at(2).ev("cluck_open", { tab: "x" });                             // one hand open on an earlier item
  j.at(5).ev("pick", { choice: "b", verdict: "wrong", tries_left: 2 });
  j.at(20); j.open("A1"); j.at(30).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 }); j.at(40).ev("pick", { choice: "c", verdict: "wrong", tries_left: 0 });
  assert.equal(j.shows.length, 0); assert.deepEqual([j.tel.at(-1).reason, j.tel.at(-1).scn, j.tel.at(-1).via], ["scn", "none", "lock"]);
  const k = helper(); ha(k); k.at(20); k.open("A1"); k.at(25).ev("cluck_open", { tab: "x" });   // ... or on this item
  k.at(30).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 }); k.at(40).ev("pick", { choice: "c", verdict: "wrong", tries_left: 0 });
  assert.equal(k.shows.length, 0); assert.equal(k.tel.at(-1).reason, "scn");
});
test("help (q): the jev line and every lockhelp event carry scn (held scn / held rng / fired)", () => {
  const j = helper(0.99); ha(j); j.at(20); j.open("A1");
  j.at(30).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });   // HA, one scenario: p .8, roll .99 -> held rng
  assert.equal(j.tel.at(-1).scn, "ha"); assert.equal(j.tel.at(-1).reason, "rng");
  assert.match(JL(j, /help /).at(-1), /jev {2}help p=0.8 via=s6 scn=ha held reason=rng/);
  const k = helper(); k.at(0); k.open("A1"); k.at(5).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.match(JL(k, /help /).at(-1), /jev {2}help p=0 via=s6 scn=none held reason=scn/);
  const f = helper(); ha(f); f.at(20); f.open("A1"); f.at(30).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(f.shows[0].scn, "ha");
});
test("help: a roll >= p holds reason=rng and spends the item", () => {
  const j = helper(0.96); j.at(0); j.open("A1");
  j.at(11).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 }); j.at(12).ev("pick", { choice: "c", verdict: "wrong", tries_left: 0 });   // S5 + lock
  assert.equal(j.shows.length, 0);
  assert.deepEqual([j.tel.at(-1).phase, j.tel.at(-1).reason, j.tel.at(-1).roll, j.tel.at(-1).p, j.tel.at(-1).via], ["held", "rng", 0.96, 0.95, "lock"]);
  j.roll(0.01); j.at(20).ev("pick", { choice: "d", verdict: "wrong", tries_left: 0 });
  assert.equal(j.shows.length, 0, "the item is spent: no second roll");
});
test("help: caps before the roll hold WITHOUT spending: gap, then a later trigger shows; No thanks doubles the gap (max 600), Open help resets it", () => {
  const j = helper(); ha(j); j.at(20); j.open("A1");
  j.at(25).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(j.shows.length, 1); j.helpEnd("no_thanks");
  assert.equal(j.state().help.gap, 120);
  j.at(40); j.open("A2");
  j.at(45).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(j.shows.length, 1); assert.equal(j.tel.at(-1).reason, "gap");
  j.at(70).ev("pick", { choice: "c", verdict: "wrong", tries_left: 0 });   // 45 s after the show: still < 120
  assert.equal(j.shows.length, 1);
  j.at(80); j.open("A3"); j.at(150).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });   // 125 s after the show; 4 wrongs in the last 3 items
  assert.equal(j.shows.length, 2, "past the doubled gap");
  j.helpEnd("no_thanks"); j.helpEnd("no_thanks"); j.helpEnd("no_thanks"); j.helpEnd("no_thanks"); j.helpEnd("no_thanks");
  assert.equal(j.state().help.gap, 600, "capped at HELP_GAP_MAX_S");
  j.helpEnd("open_help"); assert.equal(j.state().help.gap, 60);
});
test("help: d2 - a gap hold keeps the item live; a later trigger on the same item after the gap shows", () => {
  const j = helper(); ha(j); j.at(12); j.open("A1");
  j.at(15).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 }); j.helpEnd("open_help");
  j.at(20); j.open("A2"); j.at(25).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(j.shows.length, 1);
  j.at(90).ev("pick", { choice: "c", verdict: "wrong", tries_left: 0 });
  assert.equal(j.shows.length, 2); assert.equal(j.shows[1].via, "lock");
});
test("help: mode (diet, 1-try mc, proof, multi), hidden and typing hold; a lock skips typing; S2 / Q show at once (no delay)", () => {
  const diet = helper(); diet.at(0); diet.open("A1", { mode: "diet" }); diet.at(5).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(diet.shows.length, 0); assert.equal(diet.tel[0].reason, "mode");
  for (const o of [{ tries: 1 }, { type: "proof" }, { type: "multi" }]) {
    const j = helper(); j.at(0); j.open("A1", o); j.at(5).ev("pick", { choice: "b", verdict: "wrong", tries_left: 0 });
    assert.equal(j.shows.length, 0); assert.equal(j.tel[0].reason, "mode");
  }
  const ty = helper(); ty.at(0); ty.open("A1"); ty.at(4.9).input("keydown"); ty.at(5).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });   // S6 while typing
  assert.equal(ty.shows.length, 0); assert.equal(ty.tel[0].reason, "typing");
  ty.at(6).ev("pick", { choice: "c", verdict: "wrong", tries_left: 0 });
  assert.equal(ty.shows.length, 1); assert.equal(ty.shows[0].via, "lock", "the lock skips the typing cap");
  const hi = helper(); hi.at(0); hi.open("A1"); hi.at(2).vis(true); hi.at(5).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(hi.shows.length, 0); assert.equal(hi.tel[0].reason, "hidden");
  const s2 = helper(0.1, { A2: [10] }); ha(s2); s2.at(12); s2.open("A2"); s2.at(112).tick();
  assert.equal(s2.shows.length, 1); assert.equal(s2.shows[0].via, "s2"); assert.equal(s2.shows[0].delay, 0); assert.equal(s2.shows[0].p, 0.8);
  const s2n = helper(0.1, { A2: [10] }); s2n.at(0); s2n.open("A2"); s2n.at(100).tick();   // a fresh student idling: S2 alone does not offer
  assert.equal(s2n.shows.length, 0); assert.equal(s2n.tel.at(-1).reason, "scn");
});
test("help: no helpShow seat (or both P_* at 0 - the kill switch is the constants) = nothing happens; ?jev=0 has no Jev", () => {
  const j = session(); j.at(0).ev("q_open", { code: "A1", type: "mc", mode: "sugar", tries: 2 });
  j.at(5).ev("pick", { choice: "b", verdict: "wrong", tries_left: 0 });
  assert.equal(JL(j, /help /).length, 0);
  assert.equal(typeof load({ search: "?jev=0" }).win.stemJev, "undefined");
});

/* ---- J12: one arbiter — at most ONE Jev action per user event ---- */
const plain = x => JSON.parse(JSON.stringify(x));
test("J12 arbitrate (pure): precedence wins, losers held reason=prec; the prec argument is honoured; no candidates = no winner", () => {
  const A = load().win.__stemJev;
  assert.equal(typeof A.arbitrate, "function");
  const cands = [{ action: "cluck_say", via: "S6", p: 0.7 }, { action: "help_modal", via: "lock", p: 0.95 }];
  const r = A.arbitrate(cands, {}, A.PREC);
  assert.equal(r.winner.action, "help_modal");
  assert.deepEqual(plain(r.held), [{ action: "cluck_say", reason: "prec" }]);
  const rev = A.arbitrate(cands, {}, ["cluck_say", "help_modal"]);
  assert.equal(rev.winner.action, "cluck_say");
  assert.deepEqual(plain(rev.held), [{ action: "help_modal", reason: "prec" }]);
  assert.deepEqual(plain(A.arbitrate([], {}, A.PREC)), { winner: null, held: [] });
});
test("J12 arbitrate (pure): the existing caps hold by action — hidden all, typing (a lock skips it), miss + flow for the nudge only, modal for the help only; a cap-blocked front-runner gets its cap reason, not prec", () => {
  const A2 = load().win.__stemJev, arb = A2.arbitrate, PREC = A2.PREC;
  const both = [{ action: "help_modal", via: "s6", p: 0.8 }, { action: "cluck_say", via: "S6", p: 0.7 }];
  assert.deepEqual(plain(arb(both, { hidden: true }, PREC)), { winner: null, held: [{ action: "help_modal", reason: "hidden" }, { action: "cluck_say", reason: "hidden" }] });
  assert.equal(arb(both, { typing: true }, PREC).winner, null, "typing holds a non-lock help and the nudge");
  const lock = arb([{ action: "help_modal", via: "lock", p: 0.95 }, { action: "cluck_say", via: "S6", p: 0.7 }], { typing: true }, PREC);
  assert.equal(lock.winner.action, "help_modal", "the lock skips typing, as helpGate does");
  assert.deepEqual(plain(arb([{ action: "cluck_say", via: "S6", p: 0.7 }], { sinceMissS: 2 }, PREC).held), [{ action: "cluck_say", reason: "miss" }]);
  assert.deepEqual(plain(arb([{ action: "cluck_say", via: "S6", p: 0.7 }], { flow: true }, PREC).held), [{ action: "cluck_say", reason: "flow" }]);
  assert.equal(arb([{ action: "help_modal", via: "s6", p: 0.8 }], { sinceMissS: 0, flow: true }, PREC).winner.action, "help_modal", "miss / flow never held the help");
  const blocked = arb(both, { modalUp: true }, PREC);
  assert.equal(blocked.winner.action, "cluck_say", "a modal-up help loses to the nudge");
  assert.deepEqual(plain(blocked.held), [{ action: "help_modal", reason: "modal" }]);
});
test("J12 smoke: a pick that makes both the lock help modal and an S6 nudge live fires exactly one action (the help modal) and logs one held reason=prec line; the nudge's say seat never runs and its roll is not spent", () => {
  const said = [];
  const j = helper(0.1, undefined, { on: ["S6"], rand: () => 0, lines: { S6: ["x"] }, say: (l, st) => { said.push(st); return true; } });
  j.at(0); j.open("A1");
  j.at(10).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });   // S6 live; help holds scn (1 wrong, no HA yet)
  assert.deepEqual(said, [], "inside MISS_S the nudge does not fire on the miss itself");
  j.at(30).ev("pick", { choice: "c", verdict: "wrong", tries_left: 0 });   // the lock: HA by itself, p .95, roll .1 -> fires
  assert.equal(j.shows.length, 1);
  assert.equal(j.shows[0].via, "lock");
  const fired = JL(j, / fired$/);
  assert.equal(fired.length, 1, "exactly one fired line: " + JSON.stringify(fired));
  assert.match(fired[0], /jev {2}help p=0\.95 via=lock scn=ha fired$/);
  const prec = JL(j, /held reason=prec/);
  assert.equal(prec.length, 1, "exactly one held reason=prec line: " + JSON.stringify(j.state().lines));
  assert.match(prec[0], /jev {2}nudge S6 held reason=prec$/);
  assert.deepEqual(said, [], "the held nudge never reached its say seat");
});
test("J12 stall: an S2 tick with both the nudge and the help live also fires exactly one (the help) with one held reason=prec", () => {
  const said = [];
  const j = helper(0.1, undefined, { on: ["S2"], rand: () => 0, lines: { S2: ["x"] }, say: (l, st) => { said.push(st); return true; } });
  ha(j); j.at(12); j.open("A2");
  j.at(112).tick();   // S2 depth 2 (45 s fallback): the nudge trigger and the s2 help trigger go live together
  assert.equal(j.shows.length, 1); assert.equal(j.shows[0].via, "s2");
  assert.equal(JL(j, / fired$/).length, 1);
  assert.equal(JL(j, /nudge S2 held reason=prec$/).length, 1, JSON.stringify(j.state().lines));
  assert.equal(JL(j, /nudge S2 say$/).length, 0, "the nudge did not also fire on this tick");
  assert.deepEqual(said, []);
});

/* ---- JEV batch 1: J3 back-quiet, J6 reply-as-help, J17 pending check ---- */
test("J3: no nudge at the instant of a >= AWAY_STALL_S return (BACK_QUIET_S=8); 10 s later with no input tick() nudges; input 3 s after return does not", () => {
  assert.equal(load().win.__stemJev.BACK_QUIET_S, 8);
  const mk = () => { const said = []; const j = session({ A: [10, 10, 10, 10] }, { on: ["S2"], rand: lowRoll, lines: { S2: ["s2"] }, say: (l, st) => { said.push(st); return true; } }); return { j, said }; };
  const a = mk();                                                     // p75 = 10 s, so the 40 s away lands at depth 4 on return
  a.j.at(0).ev("q_open", { code: "A" }); a.j.at(5).vis(true); a.j.at(45).vis(false);
  assert.deepEqual(a.said, [], "no nudge that second (the return instant)");
  a.j.at(52.9).tick(); assert.deepEqual(a.said, [], "still inside BACK_QUIET_S");
  a.j.at(55).tick(); assert.deepEqual(a.said, ["S2"], "10 s later, no input: tick() nudges (the roll was held, not spent)");
  const b = mk();
  b.j.at(0).ev("q_open", { code: "A" }); b.j.at(5).vis(true); b.j.at(45).vis(false);
  assert.deepEqual(b.said, []);
  b.j.at(48).input(); b.j.at(55).tick(); b.j.at(60).tick();
  assert.deepEqual(b.said, [], "input 3 s after return: no nudge (fresh step, and the quiet window)");
});

test("J6: cluck_reply ok=true counts as help (log `cluck  text`); ok=false changes nothing", () => {
  const said = [];
  const j = session({}, { on: ["S6"], rand: lowRoll, lines: { S6: ["x"] }, say: (l, st) => { said.push(st); return true; } });
  j.at(0).ev("q_open", { code: "A" });
  j.at(10).ev("cluck_reply", { ok: true, kind: "wish" });
  assert.ok(j.state().lines.includes("+10.0  cluck  text"), JSON.stringify(j.state().lines));
  j.at(20).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(j.state().counts.S6, 0, "help taken before the pick: no S6 on this item");
  const k = helper();                                                 // the brief's order: wrong pick, then the reply
  k.at(0); k.open("A0", { tries: 3 });
  k.at(5).ev("pick", { choice: "b", verdict: "wrong", tries_left: 2 });
  k.at(6).ev("cluck_reply", { ok: true, kind: "wish" });
  assert.ok(k.state().lines.some(l => /cluck {2}text$/.test(l)), JSON.stringify(k.state().lines));
  k.at(20); k.open("A1");                                             // A0's help is in the history now
  k.at(30).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });   // would be HA (1 + 1 wrong, no help) without J6
  assert.equal(k.shows.length, 0, "scenario() is not ha on the next item"); assert.equal(k.state().counts.S6, 1, "only A0's pre-reply S6");
  const au = session({}, { on: ["S6"], rand: lowRoll, lines: { S6: ["x"] }, say: () => true });
  au.at(0).ev("q_open", { code: "A" });
  au.at(10).ev("cluck_reply", { ok: true, kind: "wish", auto: true });   // the background prefetch: never seen
  assert.ok(!au.state().lines.some(l => /cluck {2}text/.test(l)), "an auto reply is not visible help");
  au.at(20).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(au.state().counts.S6, 1, "auto reply changed nothing: S6 still hits");
  const f = helper();
  f.at(0); f.open("A0", { tries: 3 });
  f.at(5).ev("pick", { choice: "b", verdict: "wrong", tries_left: 2 });
  f.at(6).ev("cluck_reply", { ok: false, kind: "wish" });
  assert.ok(!f.state().lines.some(l => /cluck {2}text/.test(l)), "ok=false: no text line");
  f.at(20); f.open("A1"); f.at(30).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(f.shows.length, 1, "ok=false changes nothing: HA still fires"); assert.equal(f.shows[0].scn, "ha");
});

test("J17: _pend holds the hold nudge and the Q rule while set; a later pick clears it", () => {
  const outs = [];
  const j = session({}, { step: () => "mid", lines: { hold_mid: ["hm"] }, say: (l, st) => { outs.push(st); return true; } });
  j.at(0).ev("q_open", { code: "A" });
  j.at(1).ev("_hold", { choice: "a" });
  j.at(2).ev("_pend");
  assert.ok(j.state().lines.some(l => / {2}pend$/.test(l)), JSON.stringify(j.state().lines));
  j.at(30).tick(); assert.deepEqual(outs, [], "pend set: no hold nudge at 30 s (lim 20 s would have fired)");
  j.at(31).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });   // clears pend (and the held pick)
  j.at(32).ev("_hold", { choice: "a" });
  j.at(53).tick(); assert.deepEqual(outs, ["hold_mid"], "pick cleared pend: a fresh held pick nudges again");
  const q = session({}, { on: [] });
  q.at(0).ev("q_open", { code: "A" }); q.at(1).ev("_pend"); q.at(46).tick();
  assert.equal(q.state().counts.S2, 1, "stall still counts depth");
  assert.equal(q.state().counts.Q, 0, "pend set: the Q rule is skipped (a pending check is not 'no answer')");
});

/* ---- JEV batch 2: J2 toast outcomes, J15 snap/restore, J11 dec/out, J8 ladder + S7 ---- */
function toastSession() {
  const shown = [], timers = [];
  const toast = { show: o => shown.push(o) };
  const j = session({}, { on: ["S2"], rand: () => 0, lines: { S2: ["x"] }, toast,
    setTimeout: (cb, ms) => { timers.push({ cb, ms }); return timers.length; } });
  j.at(0).ev("q_open", { code: "A" });
  j.at(100).tick();   // S2 depth 2 (45 s fallback): the toast shows at t=100
  return { j, shown, timers, end: why => shown.at(-1).onend(why) };
}
const nudgeLines = j => j.state().lines.filter(l => /  jev  nudge (seen|tap|dismiss|away|unseen|none|took)/.test(l));

test("J2: SEEN_TOAST_MS seen clock on the toast — input at +1 s is unseen (gap unchanged), X at +3 s is a dismiss (gap x2), input at +3 s is away (gap unchanged)", () => {
  assert.equal(load().win.__stemJev.SEEN_TOAST_MS, 1500);
  const a = toastSession();
  assert.equal(a.shown.length, 1); assert.equal(a.shown[0].text, "x"); assert.equal(typeof a.shown[0].onend, "function");
  assert.equal(a.timers.length, 1); assert.equal(a.timers[0].ms, 1500, "the seen timer is armed when the toast shows");
  a.j.at(101).input();   // +1 s: before seen
  assert.deepEqual(nudgeLines(a.j), ["+101.0  jev  nudge unseen"], JSON.stringify(a.j.state().lines));
  assert.equal(a.j.state().nudge.gap, 90, "unseen leaves the gap alone");
  const b = toastSession();
  b.j.at(103); b.end("dismissed");   // the X, +3 s
  assert.ok(nudgeLines(b.j).includes("+103.0  jev  nudge dismiss"), JSON.stringify(nudgeLines(b.j)));
  assert.equal(b.j.state().nudge.gap, 180, "only a dismiss doubles the gap");
  const c = toastSession();
  c.j.at(103).input();   // +3 s: after seen
  assert.deepEqual(nudgeLines(c.j), ["+103.0  jev  nudge seen", "+103.0  jev  nudge away"], "seen logs first, then the away end: " + JSON.stringify(c.j.state().lines));
  assert.equal(c.j.state().nudge.gap, 90, "away leaves the gap alone");
  const d = toastSession();
  d.j.at(102); d.timers[0].cb();   // the seen timer fires while the toast is still up
  assert.deepEqual(nudgeLines(d.j), ["+102.0  jev  nudge seen"]);
  d.end("expired");
  assert.ok(nudgeLines(d.j).some(l => /nudge none$/.test(l)), "an expiry with no input is none: " + JSON.stringify(nudgeLines(d.j)));
  assert.equal(d.j.state().nudge.gap, 90);
  const e = toastSession();
  e.j.at(101).ev("cluck_open", { tab: "ask" });   // Cluck opened while the toast was up
  assert.deepEqual(nudgeLines(e.j), ["+101.0  jev  nudge tap"]);
  assert.equal(e.j.state().nudge.gap, 90);
});

test("J15: snap()/restore — 1 wrong on item 1, snap, a restored session, 1 wrong on item 2 makes scenario ha live (without restore: none)", () => {
  const a = helper(); a.at(0); a.open("A0", { tries: 3 });
  a.at(5).ev("pick", { choice: "b", verdict: "wrong", tries_left: 2 });
  const snap = JSON.parse(JSON.stringify(a.snap()));
  assert.deepEqual(Object.keys(snap).sort(), ["firsts", "helps", "items", "nds", "nudge", "help", "seenN", "fams", "recs", "sid", "v"].sort());
  assert.equal(snap.v, 1); assert.deepEqual(snap.items, [{ w: 1, h: false }]);
  assert.deepEqual(Object.keys(snap.nudge).sort(), ["agoS", "gap", "n"]); assert.equal(snap.nudge.gap, 90);
  assert.equal(snap.help.gap, 60);
  const b = helper(0.1, undefined, { restore: snap });
  b.at(0); b.open("A1"); b.at(10).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(b.shows.length, 1, "HA is live after restore: " + JSON.stringify(b.state().lines));
  assert.deepEqual([b.shows[0].via, b.shows[0].scn], ["s6", "ha"]);
  const c = helper(); c.at(0); c.open("A1"); c.at(10).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(c.shows.length, 0); assert.equal(c.tel.at(-1).scn, "none", "without restore the same pick is scn=none");
});

test("J11: one dec line per roll and one out line per fired action at item end; take() carries n_dec/n_seen/n_pick120", () => {
  const said = [];
  const j = session({}, { on: ["S2"], rand: () => 0, lines: { S2: ["x"] }, say: (l, st) => { said.push(st); return true; } });
  j.at(0).ev("q_open", { code: "A" });
  j.at(100).tick();   // the S2 nudge fires
  assert.deepEqual(said, ["S2"]);
  j.at(130).ev("pick", { choice: "B", verdict: "correct" });   // 30 s after the action
  j.at(140).ev("q_open", { code: "B" });   // item A ends here: the out line lands on A
  const dec = j.state().lines.filter(l => /  dec  /.test(l));
  const out = j.state().lines.filter(l => /  out  a=/.test(l));
  assert.deepEqual(dec, [], "A's lines are reset by the new item; the taken group carries them");
  assert.deepEqual([...j.take(false)].map(g => [g.c, g.n_dec, g.n_seen, g.n_pick120]), [["A", 1, 1, 1]]);
  const j2 = session({}, { on: ["S2"], rand: () => 0, lines: { S2: ["x"] }, say: () => true });
  j2.at(0).ev("q_open", { code: "A" }); j2.at(100).tick();
  assert.deepEqual(j2.state().lines.filter(l => /  dec  /.test(l)), ["+100.0  dec  a=cluck_say via=S2 p=0.7 roll=0 elig=S2 cls=-"], JSON.stringify(j2.state().lines));
  j2.at(130).ev("pick", { choice: "B", verdict: "correct" });
  j2.at(140).ev("q_open", { code: "B" });
  const g = JSON.parse(JSON.stringify(j2.take(false)));
  assert.equal(g.length, 1);
  assert.ok(g[0].l.some(l => l === "+100.0  dec  a=cluck_say via=S2 p=0.7 roll=0 elig=S2 cls=-"), JSON.stringify(g[0].l));
  assert.deepEqual(g[0].l.filter(l => /  out  a=/.test(l)), ["+140.0  out  a=cluck_say seen=1 end=away pick120=1 right=1"], JSON.stringify(g[0].l));
  const r = session({}, { on: ["S2"], rand: () => 0.99, lines: { S2: ["x"] }, say: () => true });
  r.at(0).ev("q_open", { code: "A" }); r.at(100).tick();   // roll 0.99 >= p 0.7: rolls, does not fire
  assert.deepEqual(r.state().lines.filter(l => /  dec  /.test(l)), ["+100.0  dec  a=cluck_say via=S2 p=0.7 roll=0.99 elig=S2 cls=-"]);
  r.at(140).ev("q_open", { code: "B" });
  assert.deepEqual(JSON.parse(JSON.stringify(r.take(false)[0].l.filter(l => /  out  a=/.test(l)))), [], "a rolled-but-not-fired decision writes no out line");
  assert.equal(r.take(false).length, 0);
});

test("J8: S7 fires only before any try (q.wrong === 0); _ladder logs ladder right|wrong, no hold line", () => {
  const j = session({}, { on: [] });
  j.at(0).ev("q_open", { code: "A" });
  j.at(2).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  j.at(4).ev("cluck_open", { tab: "ask" });   // < 5 s after open, but after a miss
  assert.equal(j.state().counts.S7, 0, "no S7 once a try is in");
  j.at(10).ev("_ladder", { ok: true });
  j.at(11).ev("_ladder", { ok: false });
  assert.deepEqual(j.state().lines.filter(l => /  ladder  /.test(l)), ["+10.0  ladder  right", "+11.0  ladder  wrong"]);
  assert.deepEqual(j.state().lines.filter(l => /  jev  hold /.test(l)), [], "a ladder answer is not a hold");
});

/* ---- JEV batch 3b (JB1-JB7): student buckets, cls, shadow rush, first invite, gated banks ---- */
const JB = load().win.__stemJev;
test("JB1 bucket (pure): c1 fast+successful+persisting, c2 slow/struggling, c3 lock-then-leave, \"\" under 2 answered / not answering", () => {
  assert.equal(JB.BARNUM, 1); assert.equal(JB.FIRST_S, 45);
  assert.deepEqual({ ...JB.CLASSES }, { MIN_ANSWERED: 2, FAST_S: 30, RATE: 0.6, SLOW_S: 30, SLOW_PICKS: 3, SLOW_PICK_S: 60, LEAVE_S: 60 });
  const b = JB.bucket;
  assert.equal(b({ answering: true }, [{ gap: 10, ok: true }, { gap: 20, ok: true }, { gap: 15, ok: false }]), "c1", "median 15 < 30, first-try right 2/3");
  assert.equal(b({ answering: true }, [{ gap: 50, ok: false }, { gap: 60, ok: true }]), "c2", "median 55 > 30");
  assert.equal(b({ answering: true }, [{ gap: 20, ok: false, slow: 0 }, { gap: 25, ok: false, slow: 0 }, { gap: 70, ok: true, slow: 3 }]), "c2", ">= 3 picks over 60 s even at a fast median");
  assert.equal(b({ leaveS: 30 }, [{ gap: 10, ok: true }, { gap: 20, ok: true }]), "c3", "left 30 s after a wrong pick");
  assert.equal(b({ leaveS: 30, leaveCluck: true, answering: true }, [{ gap: 10, ok: true }, { gap: 20, ok: true }]), "c1", "Cluck opened after the wrong: not a leave");
  assert.equal(b({ answering: true }, [{ gap: 10, ok: true }]), "", "only 1 answered item");
  assert.equal(b({ answering: false }, [{ gap: 10, ok: true }, { gap: 20, ok: true }]), "", "not still answering");
  assert.equal(b({ answering: true }, [{ gap: 10, ok: false }, { gap: 20, ok: false }]), "", "fast but never first-try right and not slow: no bucket");
});
function jbSession(extra = {}) {
  const shown = [];
  const j = session({}, { on: ["S2"], rand: () => 0, barnum: extra.barnum, lines: { S2: ["old-s2"], c1: ["c1-line"], c2: ["c2-line"], c3: ["c3-line"] }, toast: { show: o => shown.push(o) } });
  j.at(0).ev("q_open", { code: "A" }); j.at(70).ev("pick", { choice: "a", verdict: "correct" });    // recs: gap 70
  j.at(80).ev("q_open", { code: "B" }); j.at(160).ev("pick", { choice: "a", verdict: "correct" });   // recs: gap 80 -> session median 75 > 30 = c2
  j.at(170).ev("q_open", { code: "C" }); j.at(270).tick();                                           // S2 depth 2 stall on C
  return { j, shown };
}
test("JB2/JB3: BARNUM 1 c2 session draws the c2 line via the toast (jevOut), the dec line carries cls=c2, take() carries a flat cls", () => {
  const { j, shown } = jbSession();
  assert.equal(shown.length, 1, JSON.stringify(shown)); assert.equal(shown[0].text, "c2-line");
  const dec = j.state().lines.filter(l => /  dec  /.test(l));
  assert.ok(dec.some(l => /via=S2 .*cls=c2$/.test(l)), JSON.stringify(dec));
  j.at(280).ev("q_open", { code: "D" });
  assert.equal(j.take(false).find(g => g.c === "C").cls, "c2");
});
test("JB2: BARNUM 0 twin draws the old S2 pool line, never the bucket pool", () => {
  const { j, shown } = jbSession({ barnum: 0 });
  assert.equal(shown.length, 1); assert.equal(shown[0].text, "old-s2");
  assert.ok(j.state().lines.filter(l => /  dec  /.test(l)).some(l => /cls=c2$/.test(l)), "cls still logs the bucket (the pool draw is what BARNUM gates)");
});
test("JB5 rush (shadow, log-only): 2nd wrong < 8 s after the 1st logs dec a=none via=rush and shows nothing; a slower 2nd wrong does not", () => {
  const shown = [], said = [];
  const j = session({}, { on: [], lines: {}, toast: { show: o => shown.push(o) }, say: (l, s) => { said.push(s); return true; } });
  j.at(0).ev("q_open", { code: "A" });
  j.at(10).ev("pick", { choice: "a", verdict: "wrong", tries_left: 1 });
  j.at(15).ev("pick", { choice: "b", verdict: "wrong", tries_left: 0 });   // 5 s after the first wrong: rush
  j.at(40).ev("pick", { choice: "c", verdict: "wrong", tries_left: 0 });   // 3rd wrong, and slow: no second rush line
  const rush = j.state().lines.filter(l => /  dec  a=none via=rush/.test(l));
  assert.equal(rush.length, 1, JSON.stringify(j.state().lines));
  assert.deepEqual(shown, []); assert.deepEqual(said, []);
});
const nearLines = j => j.state().lines.filter(l => /  dec  a=none via=near/.test(l));
test("JB5 near (shadow, log-only): a sign slip with a try left logs dec a=none via=near and shows nothing", () => {
  const shown = [], said = [];
  const j = session({}, { on: [], lines: {}, toast: { show: o => shown.push(o) }, say: (l, s) => { said.push(s); return true; } });
  j.at(0).ev("q_open", { code: "A" });
  j.at(10).ev("pick", { choice: "a", verdict: "wrong", tries_left: 1, error: "sign" });
  assert.equal(nearLines(j).length, 1, JSON.stringify(j.state().lines));
  assert.deepEqual(shown, []); assert.deepEqual(said, []);
});
test("JB5 near (shadow, log-only): a unit slip with a try left logs dec a=none via=near", () => {
  const j = session({}, { on: [] });
  j.at(0).ev("q_open", { code: "A" });
  j.at(10).ev("pick", { choice: "a", verdict: "wrong", tries_left: 1, error: "units" });
  assert.equal(nearLines(j).length, 1, JSON.stringify(j.state().lines));
});
test("JB5 near (shadow, log-only): a rounding slip with a try left logs dec a=none via=near", () => {
  const j = session({}, { on: [] });
  j.at(0).ev("q_open", { code: "A" });
  j.at(10).ev("pick", { choice: "a", verdict: "wrong", tries_left: 1, error: "rounding" });
  assert.equal(nearLines(j).length, 1, JSON.stringify(j.state().lines));
});
test("JB5 near (shadow, log-only): the second wrong try in a row with a try left logs dec a=none via=near", () => {
  const j = session({}, { on: [] });
  j.at(0).ev("q_open", { code: "A" });
  j.at(10).ev("pick", { choice: "a", verdict: "wrong", tries_left: 2 });
  assert.equal(nearLines(j).length, 0, "first wrong alone is not near");
  j.at(20).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(nearLines(j).length, 1, JSON.stringify(j.state().lines));
});
test("JB5 near (shadow, log-only): the second wrong try with no try left logs nothing (near false), unlike the same pick with a try left", () => {
  const j = session({}, { on: [] });
  j.at(0).ev("q_open", { code: "A" });
  j.at(10).ev("pick", { choice: "a", verdict: "wrong", tries_left: 1 });
  j.at(20).ev("pick", { choice: "b", verdict: "wrong", tries_left: 0 });
  assert.equal(nearLines(j).length, 0, JSON.stringify(j.state().lines));
  const k = session({}, { on: [] });
  k.at(0).ev("q_open", { code: "A" });
  k.at(10).ev("pick", { choice: "a", verdict: "wrong", tries_left: 2 });
  k.at(20).ev("pick", { choice: "b", verdict: "wrong", tries_left: 1 });
  assert.equal(nearLines(k).length, 1, "control: the same second wrong with a try left is near: " + JSON.stringify(k.state().lines));
});
test("J7 first: quiet first item fires one `first` toast at FIRST_S with 5 s no input, no Q nudge on the item; recent input resets the quiet clock", () => {
  const mk = () => {
    const shown = [];
    const j = session({}, { on: ["S2", "S6", "Q"], rand: () => 0, lines: { S2: ["s2"], Q: ["q-line"], first: ["first-line"] }, toast: { show: o => shown.push(o) } });
    return { j, shown };
  };
  const a = mk();
  a.j.at(0).ev("q_open", { code: "A" });
  a.j.at(44).tick(); assert.equal(a.shown.length, 0, "44 s: too early");
  a.j.at(45).tick(); assert.equal(a.shown.length, 1); assert.equal(a.shown[0].text, "first-line");
  a.j.at(90).tick(); assert.equal(a.shown.length, 1, "once per item");
  assert.equal(a.j.state().counts.Q, 0, "the first invite replaced the Q first-item branch");
  assert.ok(!a.j.state().lines.some(l => /nudge Q/.test(l)), JSON.stringify(a.j.state().lines));
  assert.ok(a.j.state().lines.some(l => /dec .*via=first .*cls=-$/.test(l)), JSON.stringify(a.j.state().lines));
  const b = mk();
  b.j.at(0).ev("q_open", { code: "A" });
  b.j.at(44).input("keydown");
  b.j.at(46).tick(); assert.equal(b.shown.length, 0, "input 2 s ago: not quiet yet");
  b.j.at(50).tick(); assert.equal(b.shown.length, 1); assert.equal(b.shown[0].text, "first-line");
});
test("JB6 gated: no help-inviting toast on a gated bank (first invite and S2 alike); the ungated twin shows", () => {
  const mk = gated => {
    const shown = [];
    const j = session({}, { on: ["S2"], rand: () => 0, cluckGated: code => gated && code === "G1", lines: { S2: ["s2-line"], first: ["first-line"] }, toast: { show: o => shown.push(o) } });
    return { j, shown };
  };
  const a = mk(true);
  a.j.at(0).ev("q_open", { code: "G1" }); a.j.at(50).tick();
  assert.deepEqual(a.shown, [], "gated first item, 50 s stall: no toast");
  const b = mk(false);
  b.j.at(0).ev("q_open", { code: "G1" }); b.j.at(50).tick();
  assert.equal(b.shown.length, 1, "ungated twin: the first invite shows"); assert.equal(b.shown[0].text, "first-line");
  const c = mk(true);
  c.j.at(0).ev("q_open", { code: "OK" }); c.j.at(10).ev("pick", { choice: "a", verdict: "correct" });
  c.j.at(20).ev("q_open", { code: "G1" }); c.j.at(120).tick();
  assert.deepEqual(c.shown, [], "gated second item, S2 stall: no toast");
});
