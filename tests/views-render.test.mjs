// views.js (P1.1): render / stream / error boundary per statement / append-only slots (F8) / patch-merge (F4) /
// Predict never holds the answer (F5) / Doodle fallback (VISUAL-FIRST). DOM = tests/views-dom.mjs (no jsdom here).
import test from "node:test";
import assert from "node:assert/strict";
import { render, stream, mountView, register, registered, splitStatements, figDiagramOn, diagram } from "../client/cluck/openui_views/views.js";
import { readFileSync } from "node:fs";
import { LIB, MARKS, DOODLES } from "../client/cluck/openui_views/views-lib.js";
import { P10, P11, P2, DROPPED, chunk } from "../client/labs/views_demo/views-demo-src.js";
import { makePredict } from "../client/labs/views_demo/views-demo-server.js";
import { mount, html, byClass, one, all } from "./views-dom.mjs";

const slots = m => byClass(m, "vw-slot");
const tick = () => new Promise(r => setTimeout(r, 0));
const ANSWER = ["χ(P) = 3", "Three classes cover"];
/** Set/restore globals.location + globals.localStorage for one A8 flag test (undefined = absent). */
function withEnv({ search, storage }, fn) {
  const hadLoc = Object.prototype.hasOwnProperty.call(globalThis, "location"), prevLoc = globalThis.location;
  const hadStore = Object.prototype.hasOwnProperty.call(globalThis, "localStorage"), prevStore = globalThis.localStorage;
  if (search === undefined) delete globalThis.location; else globalThis.location = { search };
  if (storage === undefined) delete globalThis.localStorage; else globalThis.localStorage = storage;
  try { return fn(); } finally {
    if (hadLoc) globalThis.location = prevLoc; else delete globalThis.location;
    if (hadStore) globalThis.localStorage = prevStore; else delete globalThis.localStorage;
  }
}
/** A8 Step.fig is the 13th positional arg (after say): build the explicit Step statement with a statement ref or null. */
const stepSrc = (id, cap, fig = "null", rest = {}) => {
  const p = [rest.nodes, rest.edges, rest.tags, rest.labels, rest.front, rest.rows, rest.tex, rest.lit, rest.title, rest.hide, rest.say];
  return `${id} = Step(${JSON.stringify(cap)}${p.map(x => ", " + (x == null ? "null" : JSON.stringify(x))).join("")}, ${fig})`;
};

test("registry: every library component has a drawing, and nothing is drawn that the library does not list", () => {
  assert.deepEqual(registered().sort(), Object.keys(LIB.components).filter(n => n !== "Step").sort());
});

test("library: views-lib.js loads views/library.json, the one source (no hand-kept list beside it)", () => {
  const spec = JSON.parse(readFileSync(new URL("../shared/openui/library.json", import.meta.url), "utf8"));
  assert.deepEqual([LIB.id, LIB.version, LIB.root], [spec.id, spec.version, spec.root]);
  assert.deepEqual(Object.keys(LIB.components), Object.keys(spec.components));
  for (const [n, c] of Object.entries(spec.components)) {
    assert.deepEqual(LIB.components[n], { layer: c.layer, desc: c.description, props: c.props.properties, required: c.props.required }, n);
    assert.deepEqual(Object.keys(LIB.components[n].props), Object.keys(c.props.properties), `${n}: positional order`);
  }
  assert.deepEqual(MARKS, spec.marks);
  assert.deepEqual(DOODLES, spec.components.Doodle.props.properties.kind.enum);
  const src = readFileSync(new URL("../client/cluck/openui_views/views-lib.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\bLOCAL\b|type: "(string|array|integer)"/, "views-lib.js holds no component data of its own");
});

test("Tug: a legacy Tug statement renders as a plain Table (what | move | direction | why), never an error", () => {
  const m = mount();
  const v = render('root = View([t])\nt = Tug(["V | box squeezed | up 3 | Smaller box.", "T | gas cooled | down 2"])', m);
  assert.deepEqual(v.errors, []);
  assert.deepEqual(all(m, n => n.tagName === "TH").map(n => n.textContent), ["what", "move", "direction", "why"]);
  assert.deepEqual(all(m, n => n.tagName === "TR" && n.parentNode?.tagName === "TBODY").map(tr => tr.children.map(td => td.textContent)),
    [["V", "box squeezed", "up 3", "Smaller box."], ["T", "gas cooled", "down 2", ""]]);
});

test("render: the demo programs draw with no errors, slots in the root's order", () => {
  for (const [name, src, ids] of [["P10", P10, ["head", "legend", "walk"]], ["P11", P11, ["hints", "pick", "rv"]], ["P2", P2, ["head", "order", "why"]]]) {
    const m = mount();
    const v = render(src, m, { predict: async () => ({ ok: false, tries_left: 0 }) });
    assert.deepEqual(v.errors, [], name);
    assert.deepEqual(slots(m).map(s => s.getAttribute("data-slot")), ids, name);
    assert.ok(slots(m).every(s => s.classList.contains("on")), name);
    assert.ok(m.hasAttribute("data-vw-done"));
  }
});

test("Steps: step 1 of 4, Back off at 1, Next off at n, the table follows the step", () => {
  const m = mount();
  render(P10, m);
  const [back, next] = byClass(one(m, "vw-foot"), "btn");
  assert.equal(one(m, "vw-n").textContent, "Step 1 of 4");
  assert.ok(back.hasAttribute("disabled") && !next.hasAttribute("disabled"));
  assert.equal(one(m, "vw-cap").getAttribute("aria-live"), "polite");
  next.click(); next.click(); next.click(); next.click();
  assert.equal(one(m, "vw-n").textContent, "Step 4 of 4");
  assert.ok(next.hasAttribute("disabled"));
  assert.match(one(m, "vw-cap").textContent, /not fetched/);
  assert.equal(one(m, "vw-front").textContent, "empty", "an empty queue keeps its row");
  one(m, "vw-foot").dispatch("keydown", { key: "ArrowLeft" });
  assert.equal(one(m, "vw-n").textContent, "Step 3 of 4", "←/→ while the footer has focus");
});

/* A8 nestable figures: Step.fig + Steps with 0/1/several figures behind the default-off FIG_DIAGRAM client flag. */
const NEST_GRAPH = 'g = Graph("W 40 40, F 160 40, S 280 40", "W>F, F>S")';
const NEST_GEO = 'g2 = Geometry("A 0,0; B 3,0; C 3,4", ["seg(A,B)", "seg(B,C)", "seg(C,A)", "right(B,A,C)"], "A right triangle with legs 3 and 4.")';
const NEST_DOODLE = 'd = Doodle("star")';
const NEST = ["root = View([s])", "s = Steps(g, [a, b])", NEST_GRAPH, NEST_GEO, NEST_DOODLE,
  stepSrc("a", "One.", "g2"), stepSrc("b", "Two.", "d")].join("\n");
const NO_ANCHOR = ["root = View([s])", "s = Steps(null, [a, b])",
  'fg = Graph("A 40 40, B 160 40", "A>B")',
  'g3 = Geometry("P 0,0; Q 2,0; R 2,1", ["seg(P,Q)", "seg(Q,R)", "seg(R,P)"], "A small triangle.")',
  stepSrc("a", "One.", "fg"), stepSrc("b", "Two.", "g3")].join("\n");

test("A8 figDiagramOn: default off; ?diagram=1|on|true and 0|off|false persist stem-diagram; localStorage fallback; safe on storage errors", () => {
  const store = new Map(), ls = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  withEnv({}, () => assert.equal(figDiagramOn(), false));
  withEnv({ storage: ls }, () => assert.equal(figDiagramOn(), false));
  withEnv({ search: "?diagram=on", storage: ls }, () => { assert.equal(figDiagramOn(), true); assert.equal(store.get("stem-diagram"), "1"); });
  withEnv({ storage: ls }, () => assert.equal(figDiagramOn(), true));
  withEnv({ search: "?diagram=off", storage: ls }, () => { assert.equal(figDiagramOn(), false); assert.equal(store.get("stem-diagram"), "0"); });
  withEnv({ search: "?x=1", storage: ls }, () => assert.equal(figDiagramOn(), false));
  withEnv({ search: "?diagram=true" }, () => assert.equal(figDiagramOn(), true));
  withEnv({ search: "?diagram=false" }, () => assert.equal(figDiagramOn(), false));
  withEnv({ search: "?diagram=1", storage: { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } } }, () => assert.equal(figDiagramOn(), true));
  withEnv({ storage: { getItem() { throw new Error("blocked"); } } }, () => assert.equal(figDiagramOn(), false));
});

test("A8 Step.fig: flag off (default) ignores Step.fig: no wrapper, no nested draw, old anchor only", () => {
  withEnv({}, () => {
    const m = mount();
    const v = render(NEST, m);
    assert.deepEqual(v.errors, []);
    assert.equal(byClass(m, "vw-steps").length, 1);
    assert.equal(byClass(m, "vw-stepfig").length, 0, "flag off: no Step.fig wrapper");
    assert.equal(all(m, n => n.tagName === "SVG").length, 1, "only the Graph anchor draws");
    assert.equal(byClass(m, "vw-geo").length, 0);
    assert.equal(byClass(m, "vw-doodle").length, 0);
  });
});

test("A8 Step.fig: flag on via ?diagram=1 draws anchor + Geometry/Doodle step figures, only the current step visible", () => {
  withEnv({ search: "?diagram=1" }, () => {
    assert.equal(figDiagramOn(), true);
    const m = mount();
    const v = render(NEST, m);
    assert.deepEqual(v.errors, []);
    const stepsEl = one(m, "vw-steps"), wrappers = byClass(m, "vw-stepfig");
    assert.equal(wrappers.length, 2, "one wrapper per step with a figure");
    const anchorFig = stepsEl.children.find(n => n.classList.contains("vw-fig"));
    assert.ok(anchorFig, "Graph anchor drawn as .vw-fig");
    assert.equal(all(anchorFig, n => n.tagName === "SVG").length, 1);
    assert.equal(byClass(wrappers[0], "vw-geo").length, 1, "step 1 fig is Geometry");
    assert.equal(byClass(wrappers[1], "vw-doodle").length, 1, "step 2 fig is Doodle");
    assert.equal(all(wrappers[0], n => n.tagName === "SVG").length, 1);
    assert.equal(all(wrappers[1], n => n.tagName === "SVG").length, 1);
    assert.equal(all(m, n => n.tagName === "SVG").length, 3, "Graph anchor + Geometry + Doodle all drawn");
    const kids = stepsEl.children, capAt = kids.findIndex(n => n.classList.contains("vw-cap")), texAt = kids.findIndex(n => n.classList.contains("vw-texs"));
    for (const w of wrappers) { const at = kids.indexOf(w); assert.ok(at > capAt && at < texAt, "step figure sits after the caption and before the formula"); }
    assert.equal(wrappers[0].hasAttribute("hidden"), false, "step 1 wrapper visible");
    assert.equal(wrappers[1].hasAttribute("hidden"), true, "step 2 wrapper hidden");
    const next = one(m, "vw-next"), back = one(m, "vw-back");
    next.click();
    assert.equal(wrappers[0].hasAttribute("hidden"), true, "Next hides step 1's figure");
    assert.equal(wrappers[1].hasAttribute("hidden"), false, "Next shows step 2's figure");
    back.click();
    assert.equal(wrappers[0].hasAttribute("hidden"), false, "Back shows step 1's figure");
    assert.equal(wrappers[1].hasAttribute("hidden"), true);
  });
});

test("A8 Step.fig: Steps(null, ...) with no anchor draws the current Step.fig (Graph/Geometry), no .vw-anchor", () => {
  withEnv({ search: "?diagram=1" }, () => {
    const m = mount();
    const v = render(NO_ANCHOR, m);
    assert.deepEqual(v.errors, []);
    assert.equal(byClass(m, "vw-anchor").length, 0, "no anchor wrapper");
    const stepsEl = one(m, "vw-steps"), wrappers = byClass(m, "vw-stepfig");
    assert.equal(stepsEl.children.some(n => n.classList.contains("vw-fig")), false, "no anchor figure at steps level");
    assert.equal(wrappers.length, 2);
    assert.ok(all(wrappers[0], n => n.classList.contains("nd")).length > 0, "step 1 Graph nodes drawn");
    assert.equal(byClass(wrappers[0], "vw-fig").length, 1);
    assert.equal(byClass(wrappers[1], "vw-geo").length, 1, "step 2 Geometry drawn");
    assert.equal(all(m, n => n.tagName === "SVG").length, 2);
    assert.equal(wrappers[0].hasAttribute("hidden"), false);
    assert.equal(wrappers[1].hasAttribute("hidden"), true);
    one(m, "vw-next").click();
    assert.equal(wrappers[0].hasAttribute("hidden"), true);
    assert.equal(wrappers[1].hasAttribute("hidden"), false);
  });
});

test("A8 Steps 0 figures: head table and foot controls render, no anchor, no .vw-stepfig", () => {
  withEnv({ search: "?diagram=1" }, () => {
    const src = ["root = View([s])", 's = Steps(null, [a, b], null, ["what", "state"])',
      stepSrc("a", "One.", "null", { rows: [["x", "cur"]], title: "First" }),
      stepSrc("b", "Two.", "null", { rows: [["x", "idle"]], title: "Second" })].join("\n");
    const m = mount();
    const v = render(src, m);
    assert.deepEqual(v.errors, []);
    assert.equal(byClass(m, "vw-anchor").length, 0);
    assert.equal(byClass(m, "vw-stepfig").length, 0);
    assert.equal(byClass(m, "vw-tb").length, 1, "head table drawn");
    assert.deepEqual(all(m, n => n.tagName === "TH").map(n => n.textContent), ["what", "state"]);
    assert.equal(byClass(one(m, "vw-foot"), "btn").length, 2, "Back / Next drawn");
    assert.equal(one(m, "vw-st").textContent, "First");
    one(m, "vw-next").click();
    assert.equal(one(m, "vw-st").textContent, "Second");
    assert.equal(one(m, "vw-n").textContent, "Step 2 of 2");
  });
});

test("A8 Step.fig: a step with no fig gets no wrapper; a later step's wrapper stays hidden until current", () => {
  withEnv({ search: "?diagram=1" }, () => {
    const src = ["root = View([s])", "s = Steps(g, [a, b])", NEST_GRAPH, NEST_DOODLE,
      'a = Step("No figure here.")', stepSrc("b", "Doodle here.", "d")].join("\n");
    const m = mount();
    const v = render(src, m);
    assert.deepEqual(v.errors, []);
    const wrappers = byClass(m, "vw-stepfig");
    assert.equal(wrappers.length, 1, "only the step with a fig gets a wrapper");
    assert.equal(byClass(wrappers[0], "vw-doodle").length, 1);
    assert.equal(wrappers[0].hasAttribute("hidden"), true, "current step has no figure: the step 2 wrapper is hidden");
    one(m, "vw-next").click();
    assert.equal(wrappers[0].hasAttribute("hidden"), false, "step 2 makes its wrapper visible");
  });
});

test("stream: chunks cut mid-statement paint only completed statements, and end equal to a batch render", async () => {
  const m = mount(), v = mountView(m);
  v.push('root = View([a, b])\na = Text("hel');
  assert.deepEqual(slots(m).map(s => s.classList.contains("on")), [false, false], "the root reserved both slots; the half statement is not drawn");
  v.push('lo")\nb = Te');
  assert.equal(slots(m)[0].textContent, "hello");
  assert.equal(slots(m)[1].textContent, "", "b = Te is not a statement yet");
  v.push('xt("world")');
  v.end();
  assert.equal(m.textContent, "helloworld");
  const s = mount(), b = mount();
  await stream(chunk(P10, 11), s);
  render(P10, b);
  assert.equal(html(s), html(b));
});

test("append-only (F8): a painted statement keeps its node while later statements stream in; slots are fixed at root time", () => {
  const m = mount(), v = mountView(m);
  const parts = chunk(P10, 3);
  let head = null, count = null;
  for (const c of parts) {
    v.push(c);
    const s = slots(m);
    if (count == null && s.length) count = s.length;
    if (count != null) assert.equal(s.length, count);
    const node = s[0]?.firstChild;
    if (!head && node) head = node;
    if (head) assert.equal(s[0].firstChild, head, "the head was repainted");
  }
  v.end();
  assert.equal(count, 3);
  assert.equal(slots(m)[0].firstChild, head);
});

test("error boundary: an unknown component and a throwing component drop; siblings render", () => {
  register("Callout", (p, c) => { if (p.tag === "boom") throw new Error("kaboom"); return c.h("div", { class: "vw-callout" }, p.text); });
  try {
    const m = mount();
    const v = render('root = View([a, b, c, d])\na = Text("one")\nb = Nope("x")\nc = Callout("boom", "never")\nd = Text("four")\n', m);
    assert.deepEqual(slots(m).map(s => s.textContent), ["one", "", "", "four"]);
    assert.deepEqual(v.errors.map(e => [e.code, e.statementId]).sort(), [["render-error", "c"], ["unknown-component", "b"]]);
  } finally {
    register("Callout", (p, c) => c.h("div", { class: "vw-callout" }, c.h("div", { class: "vw-tag" }, p.tag), c.h("p", null, c.rich(p.text))));
  }
});

test("error boundary: a statement whose drawing fails on a later version keeps its last good node", () => {
  register("Answer", (p, c) => { if (p.value === "boom") throw new Error("kaboom"); return c.h("p", null, p.value); });
  try {
    const m = mount();
    const v = render('root = View([a, b])\na = Answer("ok")\nb = Text("fine")\n', m);
    const good = slots(m)[0].firstChild;
    v.patch('a = Answer("boom")');
    assert.equal(slots(m)[0].firstChild, good);
    assert.deepEqual(v.errors.map(e => [e.code, e.statementId]), [["render-error", "a"]]);
    assert.equal(slots(m)[1].textContent, "fine");
    v.patch(`a = Answer("${"x".repeat(50)}")`);          // over the 40-char cap: dropped, not the old node (F7)
    assert.equal(slots(m)[0].textContent, "");
    assert.equal(v.errors[0].code, "too-long");
  } finally {
    register("Answer", (p, c) => c.h("p", { class: "vw-p" }, c.h("span", { class: "vw-ans" }, p.value), p.text ? " " : null, p.text ? c.rich(p.text) : null));
  }
});

test("caps (F7): over a cap the statement drops with too-long", () => {
  const m = mount();
  const steps = Array.from({ length: 9 }, (_, i) => `s${i}`);
  const src = `root = View([w, t])\nw = Steps(null, [${steps}])\n${steps.map(s => `${s} = Step("x")`).join("\n")}\nt = Text("still here")\n`;
  const v = render(src, m);
  assert.equal(slots(m)[0].textContent, "");
  assert.equal(slots(m)[1].textContent, "still here");
  assert.ok(v.errors.some(e => e.code === "too-long" && e.statementId === "w"));
});

test("Predict (F5): no answer in the DOM before the pick is posted; the pick goes to predict(); the Reveal patch merges in place (F4)", async () => {
  const m = mount(), posted = [];
  const server = makePredict({ delay: 0 });
  const v = render(P11, m, { predict: async (pick, info) => { posted.push([pick, info.view, info.key]); return server(pick); } });
  for (const w of ANSWER) assert.ok(!html(m).includes(w), w);
  for (const w of ANSWER) assert.ok(!v.src.includes(w), "nor in the program the page holds");
  assert.ok(one(m, "vw-lock"), "a visible locked row");
  const pills = byClass(m, "vw-pill"), go = one(m, "vw-go"), pred = slots(m)[1].firstChild;
  assert.ok(pills[2].classList.contains("wrong") && pills[2].hasAttribute("disabled"), "4 is pre-struck");
  assert.ok(go.hasAttribute("disabled"), "Check waits for a pick");
  pills[2].click();
  assert.equal(all(m, e => e.getAttribute("aria-checked") === "true").length, 0, "a struck pill cannot be picked");
  pills[3].click();
  go.click();
  await tick(); await tick();
  assert.deepEqual(posted, [["5", "pick", "key.chi"]]);
  assert.ok(!html(m).includes("key.chi"), "the key ref is posted, never drawn");
  assert.equal(slots(m)[1].firstChild, pred, "Predict kept its node (and its state) through the patch");
  assert.equal(one(m, "vw-verdict").textContent, "Not 5.");
  assert.equal(byClass(m, "vw-pill").filter(p => p.classList.contains("wrong")).length, 2);
  assert.ok(one(m, "vw-reveal").classList.contains("open"));
  assert.match(html(m), /χ\(P\) = 3/);
  assert.equal(byClass(one(m, "vw-fig"), "cm").map(g => g.childNodes[1].textContent).join(""), "1212321332", "classes carry a digit (F12)");
  assert.deepEqual(v.errors, []);
});

test("Predict (F5): a literal answer drops the statement (bad-value); only a key.<id> ref passes", () => {
  const m = mount();
  const v = render('root = View([p])\np = Predict("", "What is χ(P)?", ["2", "3"], [], 2, "3")', m);
  assert.ok(v.errors.some(e => e.code === "bad-value" && e.statementId === "p"));
  assert.ok(!html(m).includes("vw-predict"));
});

test("Predict: a right pick ends it; no predict function = Check stays off (offline)", async () => {
  const m = mount();
  render(P11, m, { predict: makePredict({ delay: 0 }) });
  byClass(m, "vw-pill")[1].click(); one(m, "vw-go").click();
  await tick(); await tick();
  assert.ok(byClass(m, "vw-pill")[1].classList.contains("right"));
  assert.equal(one(m, "vw-verdict").textContent, "Right.");
  assert.ok(one(m, "vw-reveal").classList.contains("open"));
  const off = mount();
  render(P11, off);
  byClass(off, "vw-pill")[0].click();
  assert.ok(one(off, "vw-go").hasAttribute("disabled"));
});

test("Doodle fallback (VISUAL-FIRST): empty program, every statement dropped, garbage stream -> a Doodle, never a blank", async () => {
  for (const src of ["", DROPPED, "this is not a program", 'root = View([x])\n']) {
    const m = mount();
    render(src, m);
    assert.ok(one(m, "vw-fallback") && one(m, "vw-doodle"), JSON.stringify(src));
  }
  const m = mount();
  await stream(chunk(DROPPED, 2), m, { doodle: "heart" });
  assert.ok(one(m, "vw-doodle").classList.contains("heart"));
  const mid = mount(), v = mountView(mid);
  v.push("root = View([a])\n");
  assert.equal(one(mid, "vw-doodle"), undefined, "no Doodle while the stream is still open");
  v.push('a = Doodle("star")\n'); v.end();
  assert.ok(one(mid, "vw-doodle").classList.contains("star"));
  assert.equal(one(mid, "vw-fallback"), undefined);
});

test("splitStatements: newlines inside strings and brackets do not end a statement", () => {
  assert.deepEqual(splitStatements('a = Text("x\ny")\nb = View([c,\n d])\nc = Te'), [['a = Text("x\ny")', "b = View([c,\n d])"], "c = Te"]);
});

// Slots (views plan Oct 20, registry "slot"): "$t.<id>" strings fill from o.t; a missing id paints an outlined box data-slot=<id>
const SLOTTED = 'root = View([hd, pk])\nhd = Head("$t.title", "$t.sub")\npk = Predict("$t.tag", "$t.q", ["1", "$t.c_two"], [], 2, "key.v1")';
test("slots: $t.<id> resolves from the t map, the text drawn as text (no box)", () => {
  const m = mount();
  const v = render(SLOTTED, m, { t: { title: "Count the colours", sub: "One line", tag: "Guess", q: "How many?", c_two: "2" } });
  assert.deepEqual(v.errors, []);
  assert.equal(one(m, "vw-t").textContent, "Count the colours");
  assert.equal(one(m, "vw-sub").textContent, "One line");
  assert.equal(one(m, "vw-q").textContent, "How many?");
  assert.deepEqual(byClass(m, "vw-pill").map(b => b.textContent), ["1", "2"]);
  assert.deepEqual(byClass(m, "vw-tslot"), []);
});

test("slots: a missing id paints an outlined empty box labelled by the id (data-slot), the rest fills", () => {
  const m = mount();
  const v = render(SLOTTED, m, { t: { title: "Count the colours", q: "How many?" } });
  assert.deepEqual(v.errors, []);
  assert.equal(one(m, "vw-t").textContent, "Count the colours");
  const boxes = byClass(m, "vw-tslot");
  assert.deepEqual(boxes.map(b => b.getAttribute("data-slot")), ["sub", "tag", "c_two"]);
  assert.ok(boxes.every(b => b.textContent === b.getAttribute("data-slot")));
  const none = mount();
  render(SLOTTED, none);                                     // no t at all: every slot is a box, nothing errors
  assert.deepEqual(byClass(none, "vw-tslot").map(b => b.getAttribute("data-slot")), ["title", "sub", "tag", "q", "c_two"]);
});

test("slots: caps apply to the filled text; only a whole-string ref with a valid id is a slot", () => {
  const m = mount();
  const v = render('root = View([hd])\nhd = Head("$t.title")', m, { t: { title: "x".repeat(61) } });
  assert.equal(v.errors[0]?.code, "too-long");
  const k = mount();
  render('root = View([hd])\nhd = Head("see $t.title", "$t.Bad")', k, { t: { title: "no" } });
  assert.equal(one(k, "vw-t").textContent, "see $t.title");
  assert.equal(one(k, "vw-sub").textContent, "$t.Bad");
  assert.deepEqual(byClass(k, "vw-tslot"), []);
});

// Geometry (H): named points, every mark kind drawn as SVG; caps drop the statement
const GEO = 'root = View([g])\ng = Geometry("A 0,0; B 3,0; C 3,4; O 1.5,2", ["seg(A,B)", "seg(B,C)", "seg(C,A)", "right(B,A,C)", "dim(A,B,3 m)", "angle(A,B,C,$\\\\theta$)", "arrow(A,C,$F$)", "circle(O,0.5)", "label(C,$t.top)"], "A right triangle with legs 3 and 4.")';
const hasCls = (n, c) => (n.getAttribute?.("class") || "").split(" ").includes(c);
test("Geometry: every mark kind is an SVG element in one 1:1 figure", () => {
  const m = mount();
  const v = render(GEO, m, { t: { top: "top" } });
  assert.deepEqual(v.errors, []);
  const svg = all(m, n => n.tagName === "SVG");
  assert.equal(svg.length, 1);
  const cls = c => all(m, n => hasCls(n, c));
  assert.equal(cls("gm-seg").length, 3);
  for (const k of ["gm-right", "gm-dim", "gm-angle", "gm-arrow", "gm-circle"]) assert.equal(cls(k).length, 1, k);
  assert.equal(cls("gm-pt").length, 4);
  const texts = cls("gm-t").map(n => n.textContent);
  for (const s of ["3 m", "θ", "F", "top", "A", "B", "C", "O"]) assert.ok(texts.includes(s), s);
  assert.equal(one(m, "vw-geo").getAttribute("aria-label"), "A right triangle with legs 3 and 4.");
  // 1:1 scale: the drawing keeps the 3 by 4 box (W340: the viewBox now grows to the placed labels, so read the legs themselves)
  const L = n => Math.hypot(+n.getAttribute("x2") - +n.getAttribute("x1"), +n.getAttribute("y2") - +n.getAttribute("y1"));
  const [ab, bc, ca] = cls("gm-seg").map(L);
  assert.ok(Math.abs(ab / bc - 3 / 4) < 1e-6 && Math.abs(ca / bc - 5 / 4) < 1e-6, "1:1 scale: the drawing keeps the 3 by 4 box");
  const [x0, y0, w, hh] = svg[0].getAttribute("viewBox").split(" ").map(Number);
  for (const n of cls("gm-seg")) for (const [x, y] of [["x1", "y1"], ["x2", "y2"]].map(([a, b]) => [+n.getAttribute(a), +n.getAttribute(b)]))
    assert.ok(x > x0 && x < x0 + w && y > y0 && y < y0 + hh, "the drawing is inside the viewBox");
});

test("Geometry: over a cap (17 marks, 17 labels) or a mark on an unknown point drops the statement", () => {
  const many = Array.from({ length: 17 }, () => '"seg(A,B)"').join(", ");
  const labs = Array.from({ length: 17 }, (_, i) => `"label(A,L${i})"`).join(", ");
  for (const [src, code] of [[`root = View([g])\ng = Geometry("A 0,0; B 1,0", [${labs}])`, "too-long"],
    [`root = View([g])\ng = Geometry("A 0,0; B 1,0", [${many}])`, "too-long"],
    [`root = View([g])\ng = Geometry("A 0,0; B 1,0", ["seg(A,Z)"])`, "bad-value"]]) {
    const m = mount();
    const v = render(src, m);
    assert.ok(v.errors.some(e => e.code === code), src);
    assert.equal(all(m, n => hasCls(n, "gm-pt")).length, 0, src);
  }
});

test("stepper iteration 2 (smoke): the four abstract-mark scenes draw; title / lit / hide / say follow the step; no point names", async () => {
  const { SCENES } = await import("../archive/try/stepper-demo-src.js");
  for (const [name, src] of Object.entries(SCENES)) {
    const m = mount();
    const v = render(src, m);
    assert.deepEqual(v.errors, [], name);
    assert.ok(byClass(m, "vw-anchor").length === 1 && !all(m, n => hasCls(n, "gm-name")).length, name);
    assert.ok(byClass(m, "vw-pips").length === 1 && one(m, "vw-st").textContent.length > 0, name);
  }
  const m = mount();
  render(SCENES.circuit, m);
  const next = one(m, "vw-next"), texts = () => all(m, n => /^text$/i.test(n.tagName)).map(t => t.textContent);
  assert.equal(one(m, "vw-st").textContent, "What we need");
  assert.ok(all(m, n => hasCls(n, "gm-poly")).length === 3);
  assert.ok(all(m, n => hasCls(n, "vw-hide")).length > 0, "R is hidden at first");
  next.click(); next.click();
  assert.equal(one(m, "vw-st").textContent, "One box in their place");
  assert.ok(texts().includes("R = 6 Ω"), texts().join("|"));
  assert.ok(all(m, n => hasCls(n, "vw-dim") && hasCls(n, "ly3")).length > 0, "dim = the layer-3 shade");
});

test("prompt shape examples (smoke): every registry geo_prompt example and the program draw with no errors", () => {
  const gp = JSON.parse(readFileSync(new URL("../shared/openui/registry.json", import.meta.url), "utf8")).geo_prompt;
  for (const x of gp.examples) {
    const v = render(`root = View([s])\ns = Steps(g, [a])\n${x.src}\na = Step("We look at it.")`, mount());
    assert.deepEqual(v.errors, [], x.idea);
  }
  assert.deepEqual(render(gp.program, mount()).errors, []);
});

test("Diagram: figure slot role img alt label, figcaption.vw-cap fallback, mutable diagram[kind](data, host) hook", () => {
  const DATA = { ok: true, v: 1, kind: "flowchart", dir: "TB", nodes: [], edges: [] };
  const prog = (data, alt = "Flow chart alt") => `root = View([d])\nd = Diagram("", ${JSON.stringify(alt)}, null, ${JSON.stringify(data)})`;
  const checkFallback = (src, name) => {
    const m = mount(), v = render(src, m), fig = one(m, "vw-fig"), cap = one(fig, "vw-cap");
    assert.deepEqual(v.errors, [], name);
    assert.deepEqual([fig.getAttribute("role"), fig.getAttribute("aria-label"), cap.tagName, cap.textContent], ["img", "Flow chart alt", "FIGCAPTION", "Flow chart alt"], name);
  };
  checkFallback(prog(DATA), "missing hook"); checkFallback('root = View([d])\nd = Diagram("", "Flow chart alt")', "no data"); checkFallback(prog({}), "empty data");
  try {
    for (const [name, hook] of [["false hook", () => false], ["throwing hook", () => { throw new Error("boom"); }]]) {
      diagram.flowchart = hook; checkFallback(prog(DATA), name);
    }
    let seen = null;
    diagram.flowchart = (data, host) => { seen = data; const s = host.ownerDocument.createElement("span"); s.textContent = "drawn"; host.append(s); return true; };
    let m = mount(), v = render(prog(DATA), m);
    assert.deepEqual([v.errors, seen.kind, one(m, "vw-fig").textContent, byClass(m, "vw-cap").length], [[], "flowchart", "drawn", 0]);
    diagram.flowchart = (data, host) => { const s = host.ownerDocument.createElement("span"); s.textContent = "node"; return s; };
    m = mount(); render(prog(DATA), m); assert.equal(one(m, "vw-fig").textContent, "node");
  } finally { delete diagram.flowchart; }
});
