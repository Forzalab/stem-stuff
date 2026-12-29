// docs/design/STYLE.md as code: the rules a grep can check. Each failure names its STYLE.md section.
// Open items from STYLE.md §9 are `todo` tests: they report, they do not fail. Remove `todo` in the commit that fixes one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const CSS = ["client/answer/drill_core/app.css", "client/answer/navigation/nav.css", "client/answer/explain_box/explain-box.css"];
const JS = ["client/answer/drill_core/app.js", "client/cluck/cluck.js", "client/shell/shell.js", "client/answer/navigation/nav.js"];

/* CSS declarations outside :root blocks (token definitions), comments stripped: [{ file, sel, prop, value }] */
function decls(file) {
  const src = read(file).replace(/\/\*[\s\S]*?\*\//g, "");
  const out = [], stack = [];
  let buf = "";
  for (const ch of src) {
    if (ch === "{") { stack.push(buf.trim()); buf = ""; }
    else if (ch === "}") { flush(); stack.pop(); buf = ""; }
    else if (ch === ";") { flush(); buf = ""; }
    else buf += ch;
  }
  function flush() {
    const d = buf.trim(), i = d.indexOf(":");
    if (i < 1 || !stack.length) return;
    const sel = stack[stack.length - 1];
    if (stack.some(s => /(^|,)\s*:root\b/.test(s))) return;                    // token definitions live here
    out.push({ file, sel, prop: d.slice(0, i).trim().toLowerCase(), value: d.slice(i + 1).trim() });
  }
  return out;
}
const ALL = CSS.flatMap(decls);
const fmt = d => `${d.file} "${d.sel}" { ${d.prop}: ${d.value} }`;

test("§2.1 colours: tokens only (raw hex / rgb only in masks)", () => {
  const raw = /#[0-9a-f]{3,8}\b|rgba?\(/i;
  const bad = ALL.filter(d => !d.prop.startsWith("--") && raw.test(d.value) && !/mask/.test(d.prop) && !(d.prop === "box-shadow" && DOCK.test(d.value)));
  assert.deepEqual(bad.map(fmt), [], "use a token from app.css :root (STYLE.md §2.1)");
});

const DOCK = /^0 -10px 24px -8px rgb\(0 0 0 \/ 0\.55\)$/;                      // STYLE.md §9 #7: becomes --shadow-up
test("§2.7 shadows: tokens only, on the named layers", () => {
  const ok = v => v === "none" || v.split(/,(?![^(]*\))/).map(s => s.trim()).every(p => /^var\(--(shadow-[1234]|shadow-skirt|ai-nm-(up|in|btn)|lit-(top|warm|action|send)|shadow-raise|shadow-soft|press|well)\)$/.test(p) || /^inset 0 0 0 \d+px var\(--[a-z0-9-]+\)$/.test(p));
  const bad = ALL.filter(d => d.prop === "box-shadow" && !ok(d.value) && !DOCK.test(d.value));
  assert.deepEqual(bad.map(fmt), [], "shadows come from --shadow-1/2/3/4 (STYLE.md §2.7)");
});
test("§2.7 the raw dock shadow is a token", { todo: "STYLE.md §9 #7" }, () => {
  assert.equal(ALL.filter(d => d.prop === "box-shadow" && DOCK.test(d.value)).length, 0);
});

test("§2.5 radius: only the listed radii", () => {
  const OK = new Set(["0", "2px", "3px", "4px", "6px", "8px", "10px", "12px", "16px", "50%"]);
  const bad = ALL.filter(d => d.prop === "border-radius" && !d.value.startsWith("calc(") && !d.value.split(/\s+/).every(v => OK.has(v)));
  assert.deepEqual(bad.map(fmt), [], "radius follows size (STYLE.md §2.5)");
});

test("§2.6 borders: ONE line weight (--bw, 1px), dashed or solid; only the ask rim's 1.5px and 1px dividers", () => {
  const ok = d => {
    const v = d.value.replace(/var\(--bw(, *1px)?\)/g, "");                                          // the token (explain-box.css has a 1px fallback)
    const px = v.match(/\d*\.?\d+px/g) || [];
    return px.every(p => p === "1px" || (p === "1.5px" && d.sel === ".ask"));                  // 1px dividers; Cluck's ask rim (Tony's image 3) is the listed exception
  };
  const bad = ALL.filter(d => /^border(-(top|right|bottom|left))?(-width)?$/.test(d.prop) && !ok(d));
  assert.deepEqual(bad.map(fmt), [], "border widths: var(--bw) or 1px dividers, the ask rim's 1.5px (STYLE.md §2.6)");
});
test("§2.6 the heavy / hairline weights are retired: no --bw-alarm / --bw-hair / --bw-up / --bw-sel anywhere the app loads", () => {
  const hits = ["client/answer/drill_core/app.css", "client/answer/navigation/nav.css", "client/cluck/openui_views/views.css", "client/answer/explain_box/explain-box.css", "index.html", ...JS].flatMap(f => read(f).split("\n").map((l, i) => [f, i + 1, l]))
    .filter(([, , l]) => /--bw-(alarm|hair|up|sel)\b/.test(l)).map(([f, n, l]) => `${f}:${n} ${l.trim().slice(0, 90)}`);
  assert.deepEqual(hits, [], "one weight: use --bw; tone, not width, carries meaning (STYLE.md §2.6)");
});
test("§2.6 a wrong typed box is 1px dashed --wrong-rim (the dash survives greyscale), same size as every other state", () => {
  const bad = ALL.filter(d => d.file === "client/answer/drill_core/app.css" && d.sel === ".ff.bad" && d.prop === "border");
  assert.equal(bad.length, 1);
  assert.match(bad[0].value, /^var\(--bw\) dashed var\(--wrong-rim\)$/);
  assert.deepEqual(ALL.filter(d => /^\.ff\.bad\b/.test(d.sel) && /^(padding|right|top)/.test(d.prop)).map(fmt), [], "no offsets: the border is the same 1px as the other states");
});
test("§2.1 surface vs control vs figure tokens are split; soft fills; Deep navy is the site theme", () => {
  const root = read("client/answer/drill_core/app.css").match(/^:root \{([\s\S]*?)\n\}/m)[1];
  const tok = n => (root.match(new RegExp("--" + n + ":\\s*([^;]+);")) || [])[1]?.trim();
  assert.ok(tok("sheet") && !/var\(--card\)/.test(tok("sheet")), "--sheet (control fill) has its own value, not an alias of --card");
  assert.equal(tok("grid"), "#394a61", "--grid is its own value, not --line");
  assert.equal(tok("c1"), "#92c0ff", "--c1 (figure force blue) is not --action");
  assert.equal(tok("c1-hi"), "#c9e0ff");
  assert.equal(tok("wrong-fill"), "#2a1a24");
  assert.equal(tok("correct-fill"), "#10261f");
  assert.match(tok("shadow-2"), /rgb\(0 0 0 \/ 0\.6\)/);
  assert.deepEqual([tok("page"), tok("card"), tok("sheet"), tok("line"), tok("ink"), tok("action")], ["#02060c", "#0b1422", "#14233a", "#5e7899", "#f3f7fc", "#5aa9ff"], "Deep navy is the site theme (Tony, Nov 2); a revert to Ink (#000 / #161616 / #666666 / #3b9eff) fails here");
  assert.notEqual(tok("page"), "#000", "not Ink: the page is navy");
  assert.notEqual(tok("card"), tok("page"), "the surface is a step above the page");
  assert.ok(!/data-theme/.test(read("client/answer/drill_core/app.css") + read("client/answer/drill_core/app.js")), "Ink is not a switch: it is :root");
  assert.match(read("client/answer/drill_core/app.css"), /\.p, \.boxed \.q[^{]*\{ box-shadow: inset 0 0 0 1px var\(--line\); \}/, "surfaces keep the 1px inset line (the navy slab step is only 1.10:1)");
});
test("--c1 is for figures: UI controls use --action", () => {
  const ui = ALL.filter(d => /(^|[ ,.])(\.btn-go|\.code-box|\.opt\.pend|\.qlist|\.fq|\.mcopy|\.fcard|\.lg-go|\.rp-check)/.test(d.sel) && /var\(--c1(-hi)?\)/.test(d.value));
  assert.deepEqual(ui.map(fmt), []);
});
test("§2.6 field focus: the 2px edge, never an outline too", () => {
  const field = s => /:focus-within|textarea:focus/.test(s) && !/\.btn\b/.test(s);
  const bad = ALL.filter(d => field(d.sel) && d.prop === "outline" && d.value !== "none");
  assert.deepEqual(bad.map(fmt), [], "a focused field turns its border --focus + 1px inset; no outline (STYLE.md §2.6)");
});
test("§2.6 keyboard ring: one width (--ring)", () => {
  const bad = ALL.filter(d => (d.prop === "outline" && d.value !== "none" && !d.value.startsWith("var(--ring)")) || d.prop === "outline-width");
  assert.deepEqual(bad.map(fmt), [], "outline: var(--ring) solid var(--focus) (STYLE.md §2.6)");
});

test("§2.2 type: the text stack (ui-v7 FONT-SPLIT, Tony Nov 16: Atkinson Hyperlegible Next for text + inputs, Schibsted = titles; flag off: Schibsted + Atkinson inputs), mono or KaTeX only", () => {
  const first = v => v.split(",")[0].trim().replace(/["']/g, "");
  const OK = v => ["inherit", "var(--font)", "var(--font-input)", "var(--mono)", "Schibsted Grotesk", "Atkinson Hyperlegible", "Atkinson Hyperlegible Mono", "Atkinson Hyperlegible Next", "var(--font-title)"].includes(first(v)) || /^KaTeX_/.test(first(v));
  const bad = ALL.filter(d => d.prop === "font-family" && !OK(d.value));
  assert.deepEqual(bad.map(fmt), [], "no third family (STYLE.md §2.2)");
});

test("§2.1 retired colour tokens stay gone (PALETTE-v3 §1: one warm family, unified v5)", () => {
  const RETIRED = /--(mark|ok|bad|ok-(rim|ico|fill)|bad-(rim|ico|fill)|ai|ai-(soft|edge|send|send-ink|strong|sheet|muted|rule|on-ct|ink)|rw-(sun|sun-dk|tang|tang-dk|tang-ink|magenta|pink|cream|rust|floor|bar|text|soft|lav|v\d+|g-[a-z-]+|wc-[a-z-]+|goldify))\b(?!-)/;
  const code = f => read(f).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, m => m.replace(/[^\n]/g, " "));   // comments blanked, lines kept
  const hits = ["client/answer/drill_core/app.css", "client/answer/navigation/nav.css", "client/rewards/rewards.css", "client/rewards/fx.js", "client/shell/offline.js"].flatMap(f => code(f).split("\n").map((l, i) => [f, i + 1, l]))
    .filter(([, , l]) => RETIRED.test(l)).map(([f, n, l]) => `${f}:${n} ${l.trim().slice(0, 90)}`);
  assert.deepEqual(hits, [], "use the v5 role (app.css :root)");
});
test("§2.2 weights: 400 (--w-body: 400, 450 under ui-v7) and 600 (--w-em); C4a ui-v7 list uses mock weights 750/650/500", () => {
  const w = v => (v.match(/^(?:font-weight:)?\s*(\d{3})/) || [])[1];
  /* C4a SPEC2 mock (Tony-approved): row number 750, current title 650, twin letter 500; scoped to the v7 question list only */
  const listMock = d => d.sel.includes("html.ui-v7 #qlist") && d.prop === "font-weight" && ["500", "650", "750"].includes(d.value);
  const bad = ALL.filter(d => d.sel !== "@font-face" && !listMock(d) && (d.prop === "font-weight" && !["400", "600", "var(--w-em)", "var(--w-body)", "var(--w-body, 400)", "inherit", "normal"].includes(d.value)) || (d.prop === "font" && w(d.value) && !["400", "600"].includes(w(d.value))));
  assert.deepEqual(bad.map(fmt), [], "two weights site-wide (STYLE.md §2.2), only the C4a v7 list mock has 750/650/500");
});
test("§2.2 no italic outside math and Cluck's reply emphasis", () => {
  // @font-face registers a real face, it styles no text; Cluck's *x* is the one UI exception (Tony, Dec 7 V2)
  const OK = sel => /katex/i.test(sel) || sel === "@font-face" || sel === ".wtext em";
  const bad = ALL.filter(d => d.prop === "font-style" && d.value === "italic" && !OK(d.sel));
  assert.deepEqual(bad.map(fmt), [], "italic lives in $..$ and Cluck's .wtext em only (STYLE.md §2.2)");
  for (const sel of ["em", ".foo em", ".wtext em strong", ".wtext em, .x"]) assert.equal(OK(sel), false, sel);
});

test("§4 no colour emoji in the UI", () => {
  const hits = ["index.html", ...JS].flatMap(f => read(f).split("\n").map((l, i) => [f, i + 1, l]).filter(([, , l]) => /\p{Emoji_Presentation}/u.test(l)));
  assert.deepEqual(hits.map(([f, n, l]) => `${f}:${n}: ${l.trim().slice(0, 80)}`), [], "drawn sprite symbols, not emoji (STYLE.md §4)");
});

test("§3 Toast: one element", () => {
  assert.equal((read("index.html").match(/id="toast"/g) || []).length, 1, "one #toast (STYLE.md §3 Toast)");
});
test("§3 Toast: the caret on every toast, the MC row too", () => {
  const off = ALL.filter(d => d.sel.includes("#toast") && d.sel.includes("::before") && d.prop === "display" && d.value === "none");
  assert.deepEqual(off.map(fmt), []);
});

test("§5 Keyboard: no new shortcuts (keydown only on the listed elements)", () => {
  // window: Escape closes the toast. codeIn: the combobox. q: MC choice keys. inp: Enter submits a box. sash: silent a11y.
  // nav.js btn / panel: the list combobox. ([ and ] prev / next were removed: Tony, Oct 2 ~23:59 PT.)
  const ALLOW = { "client/answer/drill_core/app.js": ["window", "codeIn", "q", "inp", "sash"], "client/cluck/cluck.js": ["inp"], "client/shell/shell.js": ["sash"], "client/answer/navigation/nav.js": ["btn", "panel"] };
  const bad = [];
  for (const f of JS) for (const m of read(f).matchAll(/(?:^|[^\w.])(?:(\w+)\.)?addEventListener\(\s*["']key(?:down|up|press)["']/gm)) {
    const who = m[1] || "window";
    if (!ALLOW[f].includes(who)) bad.push(`${f}: ${who}.addEventListener(keydown)`);
  }
  assert.deepEqual(bad, [], "a new key handler is a new shortcut (STYLE.md §5 Keyboard)");
});

/* rewards/rewards.css: the sugar reward skin may look like a game, but only on its own nodes (docs/design/REWARDS-WIRING.md §7) */
test("rewards skin is scoped: every rule styles a .rw-* or .fx-* node, no :root, never the question UI", () => {
  const css = read("client/rewards/rewards.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const sels = [], stack = [];
  let buf = "";
  for (const ch of css) {
    if (ch === "{") { const pre = buf.trim(); if (!pre.startsWith("@") && !stack.some(x => /^@keyframes/.test(x))) sels.push(pre); stack.push(pre); buf = ""; }
    else if (ch === "}") { stack.pop(); buf = ""; }
    else if (ch === ";") buf = "";
    else buf += ch;
  }
  assert.ok(sels.length > 40, "parsed the rules");
  const bad = sels.flatMap(s => s.split(",").map(x => x.trim())).filter(x => {
    const comp = x.split(/\s+|>|\+|~/).filter(Boolean), at = comp.findIndex(c => /\.(rw|fx)-/.test(c));
    return /:root/.test(x) || /#q\b|\.opt\b|#toast|#fb\b|\.cluck|#wish/.test(x) || at < 0 || comp.slice(at + 1).some(c => /^[.#]/.test(c) && !/\.(rw|fx)-/.test(c));
  });
  assert.deepEqual(bad, [], "rewards.css styles only .rw-* / .fx-* nodes");
  const tokens = [...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(m => m[1]).filter(t => !/^--(rw|fx)-/.test(t) && !["--p", "--fs", "--c", "--n", "--cell"].includes(t));
  assert.deepEqual(tokens, [], "reward tokens are --rw-* / --fx-*: never an app token name");
});

test("number badges: line-height 1, so the digit sits in the middle (Tony, Oct 5: the formula card's 1 rode ~2.5px high)", () => {
  for (const sel of [".wtext .wnum", ".orig-sol li::before"])
    assert.ok(ALL.some(d => d.sel === sel && d.prop === "line-height" && d.value === "1"), sel);
});

test("Tony, Oct 18: no :hover tint on a Cluck message; the pointer cursor is for the typing only; the sash grip has no 16rem cap, no rail", () => {
  assert.deepEqual(ALL.filter(d => /\.msg\b[^,]*:hover/.test(d.sel)).map(fmt), [], "no :hover on .msg");
  assert.ok(ALL.some(d => d.sel === ".wtext.wrun" && d.prop === "cursor" && d.value === "pointer"));
  assert.ok(!ALL.some(d => d.sel === ".wtext" && d.prop === "cursor"), ".wtext itself has no cursor");
  assert.ok(ALL.some(d => d.sel === "html.side .sash::before" && d.prop === "top" && d.value === "calc(50dvh - 24px)"));
  assert.ok(!ALL.some(d => d.sel === "html.side .sash" && d.prop === "min-height"));
  assert.ok(ALL.some(d => d.sel === "html.side .sash::after" && d.prop === "background" && d.value === "none"));
  assert.ok(!ALL.some(d => d.sel === ".rot.docked .duo" && /^scrollbar-/.test(d.prop)));
});
