// KIND-TOUCH: two pie parts that touch never have the same look, in any state (Tony, Dec 23: "note that for our C/I testcase").
// Real views.js + kind-pie.js, 2 to 5 parts: rest, each part asked, each pair (asked i, second j). Look = marks + turn of the pattern, or the
// solid colour; two solid colours closer than 3 : 1 count as the same. Also: all gaps of a pie equal, a thin part stays visible, and two pies
// on one page (drawn one after the other AND at the same moment) each use only their own patterns; the space between the marks of a pattern at
// 390 (4 px or more, two pinned exceptions); parts of 0 (legend line only); the alt cap in code points; hard samples at 390 and 1280: no overlap, nothing sideways, "%" only when the values add up to 100.
// Usage: node tests/kind-touch.smoke.mjs [--fault samecolour | sameid | overlap | tightmarks]   (a fault is planted in the page after the drawing: must be red)
import { createRequire } from "node:module";
import { createServer } from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { freePort } from "./lib/boot.mjs";
import { launchBrowser } from "./pw-browser.mjs";
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FI = process.argv.indexOf("--fault"), FAULT = FI >= 0 ? process.argv[FI + 1] : null;
if (FI >= 0 && !["samecolour", "sameid", "overlap", "tightmarks"].includes(FAULT)) { console.error("unknown fault, use samecolour | sameid | overlap | tightmarks"); process.exit(2); }
const NAMES = ["Units", "Sign", "Moles", "Vector", "Rounding"], VALUES = { 2: [70, 30], 3: [55, 30, 15], 4: [45, 30, 15, 10], 5: [40, 25, 15, 12, 8] };
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/client/answer/drill_core/app.css"><link rel="stylesheet" href="/client/cluck/openui_views/views.css">
<style>html,body{margin:0}</style></head><body class="ai-skin ai-box"><div class="vw" id="mount"></div><script type="module">
import { render } from "/client/cluck/openui_views/views.js"; import drawPie from "/client/cluck/openui_views/kind-pie.js"; window.__draw = drawPie;
window.__render = p => { const m = document.getElementById("mount"); m.replaceChildren(); return render(p, m, {}).errors.map(e => String(e.message || e)); }; window.__ready = true;</script></body></html>`;
const MIME = { ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json" };
const S = (name, slices, ...picks) => ({ name, data: { ok: true, v: 1, kind: "pie", title: "", slices: slices.map(([label, value]) => ({ label, value })) }, picks: [[], ...picks] });
const WORDS = ["The wrong unit was used in the last line", "Sign of the work term was turned around!", "Moles were not balanced before the ratio", "Vector parts were added like plain length", "Rounding was done much too early in step."], ONEWORD = NAMES.map((_, i) => "ABCDE"[i] + "bcdefghijklmnopqrstuvwxyzabcdefghijklmno");
const HARD = [
  S("one part", [["All", 100]], ["All"]), S("one part, value 1", [["All", 1]], ["All"]), S("96 1 1 1 1", [["Large", 96], ["A", 1], ["B", 1], ["C", 1], ["D", 1]], ["A"], ["Large", "A"], ["B", "Large"]),
  S("sum 60", [["Units", 30], ["Sign", 20], ["Moles", 10]], ["Units"], ["Units", "Sign"]), S("decimals", [["Units", 33.3], ["Sign", 33.3], ["Moles", 33.4]], ["Moles", "Units"]),
  S("names of 40 letters", WORDS.map((l, i) => [l, VALUES[5][i]]), [WORDS[0], WORDS[1]]), S("words of 40 letters", ONEWORD.map((l, i) => [l, VALUES[5][i]]), [ONEWORD[0], ONEWORD[1]]),
  S("two equal names", [["Same", 40], ["Same", 35], ["Other", 25]], ["Same"], ["Same", "Other"]), S("course words", [["Thermodynamics", 40], ["Equilibrium constant", 30], ["Electrochemistry", 30]], ["Thermodynamics", "Electrochemistry"]),
  S("long values", [["Units", 1234567], ["Sign", 2345678], ["Moles", 98765]], ["Units", "Sign"]), S("code words", [["grade()", 70], ["check(step)", 30]], ["grade()", "check(step)"]) ];

let fails = 0;
const say = (ok, text) => { if (!ok) fails++; process.stdout.write(`${ok ? "PASS" : "FAIL"} ${text}\n`); };
const pie = values => ({ ok: true, v: 1, kind: "pie", title: "", slices: values.map((value, i) => ({ label: NAMES[i], value })) });
const program = pies => `root = View([${pies.map((_, i) => "d" + i).join(", ")}])\n` + pies.map(([data, emphasis], i) => `d${i} = Diagram("", "A pie.", ${JSON.stringify(emphasis)}, ${JSON.stringify(data)})`).join("\n");

/* == runs in the page == */
function readPies() {
  const lum = el => { const c = getComputedStyle(el).fill.match(/[\d.]+/g).slice(0, 3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] + .05; };
  const refOf = el => /url\(["']?#([^"')]+)/.exec(getComputedStyle(el).fill)?.[1] ?? null;
  // marks and turn, without colours: what is left on a grey print
  const lookOf = pat => (/rotate\([^)]*\)/.exec(pat.getAttribute("patternTransform") || "")?.[0] ?? "") + pat.getAttribute("width") + [...pat.children].slice(1).map(k => k.tagName + ["x", "y", "width", "height", "cx", "cy", "r"].map(a => k.getAttribute(a)).join(",")).join(";");
  return [...document.querySelectorAll(".vw-fig svg[data-kind=pie]")].map(svg => {
    const all = sel => [...svg.querySelectorAll(sel)], shapes = [...all(".kf-part"), ...all(".kf-swatch")], own = new Set(all("pattern").map(p => p.id));
    const read = el => { const id = refOf(el), pat = id && document.getElementById(id); return { id, look: id ? (pat ? lookOf(pat) : "missing") : getComputedStyle(el).fill, solid: !id, lum: id ? null : lum(el), n: +el.dataset.part }; };
    return { parts: all(".kf-part").map(read), swatches: all(".kf-swatch").map(read), ids: all("pattern").map(p => p.id), foreign: shapes.map(refOf).filter(id => id && (!own.has(id) || document.getElementById(id)?.ownerSVGElement !== svg)) };
  });
}
// width of each gap on three rings between hole and rim, and the drawn arc of the thinnest part on the outer rim, in drawing units
function readGaps() {
  const svg = document.querySelector(".vw-fig svg"), parts = [...svg.querySelectorAll(".kf-part")], cx = +svg.dataset.cx, cy = +svg.dataset.cy, N = 14400, out = [], inside = (e, x, y) => { const p = new DOMPoint(x, y); return e.isPointInFill(p) || e.isPointInStroke(p); };
  const ring = r => Array.from({ length: N }, (_, k) => { const t = k / N * 2 * Math.PI, x = cx + Math.sin(t) * r, y = cy - Math.cos(t) * r; return parts.findIndex(e => inside(e, x, y)); });
  for (const r of [46, 62, 78]) {
    const on = ring(r), st = on.findIndex((v, k) => v >= 0 && on[(k + N - 1) % N] < 0); let run = 0;
    if (st >= 0) for (let k = 0; k <= N; k++) { if (on[(st + k) % N] < 0) run++; else if (run) { out.push(2 * r * Math.sin(run / N * Math.PI)); run = 0; } }
  }
  const rim = ring(85.5);
  return { gaps: out, thin: Math.min(...parts.map((_, i) => rim.filter(v => v === i).length / N * 2 * Math.PI * 85.5)) };
}
// space between two marks of one pattern, smallest per look, in px as drawn here
function readMarks() {
  const svg = document.querySelector(".vw-fig svg"), scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
  return [...svg.querySelectorAll("pattern")].map(pat => {
    const v = (e, k) => +e.getAttribute(k), tw = v(pat, "width"), th = v(pat, "height"), marks = []; let min = Infinity;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const e of [...pat.children].slice(1)) marks.push(e.tagName === "circle" ? { x: v(e, "cx") + i * tw, y: v(e, "cy") + j * th, w: 0, h: 0, r: v(e, "r") } : { x: v(e, "x") + i * tw, y: v(e, "y") + j * th, w: v(e, "width"), h: v(e, "height"), r: 0 });
    marks.forEach((a, i) => marks.slice(i + 1).forEach(b => { const d = Math.hypot(Math.max(a.x - b.x - b.w, b.x - a.x - a.w, 0), Math.max(a.y - b.y - b.h, b.y - a.y - a.h, 0)) - a.r - b.r; if (d > .01) min = Math.min(min, d); }));   // 0 = one line or dash that goes on in the next tile
    return +(min * scale).toFixed(2);
  });
}
function readWords() {
  const svg = document.querySelector(".vw-fig svg"), vb = svg.viewBox.baseVal, cx = +svg.dataset.cx, cy = +svg.dataset.cy, bad = [], all = sel => [...svg.querySelectorAll(sel)], hit = (a, b) => Math.min(a.r, b.r) - Math.max(a.x, b.x) > .3 && Math.min(a.b, b.b) - Math.max(a.y, b.y) > .3;
  const words = all("text").map(e => { const b = e.getBBox(), f = +e.getAttribute("font-size"), y = +e.getAttribute("y"), s = getComputedStyle(e); return { t: e.textContent, c: e.getAttribute("class"), x: b.x, r: b.x + b.width, y: y - f * .74, b: y + (e.getAttribute("class") === "kf-num" ? 0 : f * .22), fs: f, fill: s.fill, weight: s.fontWeight, stroke: s.stroke }; });   // y to b = the ink of the line; digits do not go under it
  const box = (e, t) => { const b = e.getBBox(); return { t, x: b.x, y: b.y, r: b.x + b.width, b: b.y + b.height }; }, swatches = all(".kf-swatch").map(e => box(e, "swatch")), plates = all(".kf-plate").map(e => box(e, "plate")), far = w => Math.hypot(Math.max(w.x - cx, cx - w.r, 0), Math.max(w.y - cy, cy - w.b, 0));
  [...words, ...swatches].forEach((a, i, list) => { if (a.x < -.5 || a.y < -.5 || a.r > vb.width + .5 || a.b > vb.height + .5) bad.push("outside: " + a.t); for (const b of list.slice(i + 1)) if (hit(a, b)) bad.push(`${a.t} over ${b.t}`); });
  for (const w of words) {
    if ((/kf-(name|value)/.test(w.c) || (w.c === "kf-num" && Math.hypot((w.x + w.r) / 2 - cx, w.b - 6 - cy) > 86)) && far(w) < 86) bad.push("on the ring: " + w.t);
    if (w.c === "kf-hole" && Math.hypot((w.r - w.x) / 2, 0) > 38) bad.push("wider than the hole: " + w.t);
    if (w.c === "kf-num") for (const p of plates) if (hit(w, p) && (w.x < p.x + 1 || w.r > p.r - 1)) bad.push("wider than its plate: " + w.t);
  }
  return { bad, words: words.map(({ t, c, fs, fill, weight, stroke }) => ({ t, c, fs, fill, weight, stroke })), away: words.filter(w => w.c === "kf-num" && far(w) >= 86).map(w => w.t), wide: document.documentElement.scrollWidth - innerWidth, alt: document.querySelector(".vw-fig").getAttribute("aria-label") };
}

const port = await freePort(), BASE = `http://127.0.0.1:${port}`;
const srv = createServer((q, s) => {
  const u = decodeURIComponent(q.url.split("?")[0]); if (u === "/__touch__.html") { s.writeHead(200, { "content-type": "text/html" }); return s.end(PAGE); }
  const f = path.resolve(ROOT, "." + u); if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); s.end(fs.readFileSync(f));
});
await new Promise((ok, no) => { srv.once("error", no); srv.listen(port, "127.0.0.1", ok); });
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
try {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" })).newPage(), errs = []; page.on("pageerror", e => errs.push(String(e.message || e)));
  await page.goto(BASE + "/__touch__.html", { waitUntil: "load" }); await page.waitForFunction(() => window.__ready === true, null, { timeout: 10000 });
  const draw = async (...pies) => {
    const bad = await page.evaluate(p => window.__render(p), program(pies)); if (bad.length) throw new Error("render: " + bad.join("; "));
    await page.waitForFunction(n => document.querySelectorAll(".vw-fig svg[data-kind=pie]").length === n, pies.length, { timeout: 10000 });
  };
  const same = (a, b) => a.look === "missing" || a.look === b.look || (a.solid && b.solid && Math.max(a.lum, b.lum) / Math.min(a.lum, b.lum) < 3);

  /* == parts that touch == */
  for (const n of [2, 3, 4, 5]) {
    const states = [[]]; for (let i = 0; i < n; i++) { states.push([i]); for (let j = 0; j < n; j++) if (j !== i) states.push([i, j]); }
    const bad = []; let pairs = 0;
    for (const st of states) {
      await draw([pie(VALUES[n]), st.map(i => NAMES[i])]);
      if (FAULT === "samecolour" && st.length === 2) await page.evaluate(([i, j]) => { const at = k => document.querySelector(`.kf-part[data-part="${k}"]`), a = at(i), b = at(j); if (!a || !b) return; for (const k of ["fill", "stroke"]) b.setAttribute(k, a.getAttribute(k)); }, st);
      const [{ parts, swatches }] = await page.evaluate(readPies), why = `[${st}]`;
      if (parts.length !== n || swatches.length !== n) { bad.push(`${why} ${parts.length} parts, ${swatches.length} swatches`); continue; }
      parts.forEach((p, i) => { if (p.look !== swatches[i].look) bad.push(`${why} part ${i} is not like its swatch`); if (p.solid !== (i === st[0])) bad.push(`${why} part ${i} ${p.solid ? "is" : "is not"} solid`); });
      for (let i = 0; i < (n === 2 ? 1 : n); i++) { pairs++; if (same(parts[i], parts[(i + 1) % n])) bad.push(`${why} ${i} and ${(i + 1) % n} look the same`); }
    }
    say(!bad.length && pairs > 0, `${n} parts: ${states.length} states, ${pairs} pairs that touch, ${bad.length} bad${bad.length ? ": " + bad.slice(0, 4).join(" | ") : ""}`);
  }

  /* == gaps: 5 wide, one smaller width for all when a part is under 3.5 percent == */
  if (!FAULT) for (const [values, st] of [[VALUES[2], []], [VALUES[3], [0]], [VALUES[4], [1, 2]], [VALUES[5], []], [VALUES[5], [4, 0]], [[96, 1, 1, 1, 1], []], [[1, 99], [0]]]) {
    await draw([pie(values), st.map(i => NAMES[i])]);
    const { gaps, thin } = await page.evaluate(readGaps), lo = Math.min(...gaps), hi = Math.max(...gaps), small = Math.min(...values) < 3.5;
    say(gaps.length === values.length * 3 && hi - lo <= .35 && (small ? lo > .5 : lo >= 3 && hi <= 6) && thin >= 1, `gaps of ${values.join(" ")} [${st}]: ${gaps.length}, ${lo.toFixed(2)} to ${hi.toFixed(2)}, thinnest part ${thin.toFixed(2)} on the rim`);
  }

  /* == space between the marks at 390: 4 px or more. Two dot looks of the locked mock are tighter (BRIEF-6 AC3, corrected Dec 23); a third one is red == */
  const tight = new Set(), seen = [];
  for (const n of [2, 3, 4, 5]) {
    await draw([pie(VALUES[n]), []]); if (FAULT === "tightmarks") await page.evaluate(() => document.querySelectorAll(".vw-fig pattern[width='18'] rect[rx]").forEach(r => r.setAttribute("width", "15")));
    const gaps = await page.evaluate(readMarks); seen.push(...gaps); for (const g of gaps) if (g < 4) tight.add(g);
  }
  const got = [...tight].sort((a, b) => a - b), pinned = [2.56, 2.84];
  say(seen.length === 28 && seen.every(Number.isFinite) && got.length === 2 && got.every((g, i) => Math.abs(g - pinned[i]) <= .015), `space between marks at 390: ${seen.length} patterns, under 4 px: ${got.join(", ")} (pinned ${pinned.join(", ")})`);

  /* == hard samples == */
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const { name, data, picks } of HARD) {
      const bad = [], values = data.slices.map(s => s.value), full = values.reduce((a, v) => a + Math.round(v * 10), 0) === 1000, given = values.map(v => v + (full ? "%" : "")); let sizes = "";
      for (const pick of picks) {
        await draw([data, pick]); if (FAULT === "overlap") await page.evaluate(() => { const v = document.querySelector(".kf-value"); v.setAttribute("x", +document.querySelector(".kf-name").getAttribute("x") + 30); });
        const r = await page.evaluate(readWords), said = c => r.words.filter(w => w.c === c), one = pick.find(p => data.slices.filter(s => s.label === p).length === 1); bad.push(...r.bad.map(b => `[${pick}] ${b}`));
        if (r.wide > 0) bad.push(`[${pick}] ${r.wide} px sideways`); if (r.alt !== "A pie.") bad.push("alt text " + r.alt);
        if (said("kf-value").map(w => w.t).join() !== given.join() || said("kf-num").some(w => !given.includes(w.t)) || (!full && r.words.some(w => w.t.includes("%")))) bad.push(`[${pick}] numbers ${r.words.map(w => w.t)}`);
        if (said("kf-hole").map(w => w.t).join() !== (one ? given[data.slices.findIndex(s => s.label === one)] : "")) bad.push(`[${pick}] hole ${said("kf-hole").map(w => w.t)}`);
        sizes = said("kf-name")[0].fs;
        // the second part is too thin for its number: outside the ring, white, bold, no halo (it stands on the panel)
        if (name === "96 1 1 1 1" && pick.join() === "Large,A") { const [w] = said("kf-num"); if (said("kf-num").length !== 1 || r.away.join() !== "1%" || w.fill !== "rgb(243, 236, 227)" || w.weight !== "700" || w.stroke !== "none") bad.push("second number outside " + JSON.stringify(w)); }
      }
      say(!bad.length, `${width} ${name}: ${picks.length} states, names ${sizes}${bad.length ? ": " + bad.slice(0, 4).join(" | ") : ""}`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });

  /* == a value so long that no name fits beside it: the figure gives its alt text == */
  if (!FAULT) {
    const long = v => page.evaluate(async p => { window.__render(p); for (let i = 0; i < 100; i++) { await new Promise(r => setTimeout(r, 10)); if (document.querySelector(".vw-fig svg")) break; } const f = document.querySelector(".vw-fig"); return { svg: !!f.querySelector("svg"), text: f.textContent }; }, program([[{ ok: true, v: 1, kind: "pie", title: "", slices: [{ label: "Units", value: v }, { label: "Sign", value: 1 }] }, []]]));
    const short = await long(123456789012345), tooLong = await long(1.2e29);
    say(short.svg && !tooLong.svg && tooLong.text === "A pie.", `value of 15 digits is drawn: ${short.svg}, value of 30 digits gives the text: "${tooLong.text}"`);
  }

  /* == parts of 0: a legend line, no slice, no number on the ring, no gap; the pie of the other parts stays as it is == */
  if (!FAULT) {
    const shown = (data, pick) => page.evaluate(async p => { window.__render(p); for (let i = 0; i < 100; i++) { await new Promise(r => setTimeout(r, 10)); if (document.querySelector(".vw-fig svg")) break; } const f = document.querySelector(".vw-fig"); return { svg: !!f.querySelector("svg"), text: f.textContent }; }, program([[data, pick]]));
    for (const [values, st] of [[[40, 60, 0], []], [[40, 60, 0], [2]], [[40, 60, 0], [0, 2]], [[40, 0, 60], [1]], [[30, 20, 0], [2]], [[100, 0], []], [[100, 0], [1]], [[40, 25, 20, 15, 0], []], [[40, 25, 20, 15, 0], [4, 0]], [[100, 0, 0, 0, 0], [3]]]) {
      const name = `0 part: ${values.join(" ")} [${st}]`;
      if (!(await shown(pie(values), st.map(i => NAMES[i]))).svg) { say(false, `${name}: not drawn`); continue; }
      const [{ parts, swatches }] = await page.evaluate(readPies), r = await page.evaluate(readWords), { gaps, thin } = await page.evaluate(readGaps), said = c => r.words.filter(w => w.c === c).map(w => w.t);
      const grounds = await page.evaluate(() => [...document.querySelectorAll(".vw-fig .kf-swatch")].map(e => { const id = /#([^"')]+)/.exec(e.getAttribute("fill"))?.[1]; return id ? document.getElementById(id).firstChild.getAttribute("fill") : "solid"; }));
      const drawn = values.flatMap((v, i) => v > 0 ? [i] : []), zero = values.flatMap((v, i) => v > 0 ? [] : [i]), unit = values.reduce((a, v) => a + v, 0) === 100 ? "%" : "", bad = [...r.bad];
      if (parts.map(p => p.n).join() !== drawn.join()) bad.push("slices " + parts.map(p => p.n));
      if (swatches.length !== values.length || said("kf-value").join() !== values.map(v => v + unit).join() || values.some((_, i) => !said("kf-name").includes(NAMES[i]))) bad.push("legend " + r.words.map(w => w.t));
      if (said("kf-num").includes("0" + unit)) bad.push("0 on the ring");
      if (said("kf-hole").join() !== (st.length ? values[st[0]] + unit : "")) bad.push("hole " + said("kf-hole"));
      if (st.length && !swatches[st[0]].solid) bad.push("asked swatch is not amber");
      if (st.length > 1 && !/two/.test(grounds[st[1]])) bad.push("second asked swatch is not olive: " + grounds[st[1]]);
      for (const p of parts) if (p.look !== swatches[p.n].look) bad.push(`part ${p.n} is not like its swatch`);
      parts.forEach((p, i) => { if (parts.length > 1 && same(p, parts[(i + 1) % parts.length])) bad.push(`${p.n} and ${parts[(i + 1) % parts.length].n} look the same`); });
      for (const z of zero) if (!swatches[z].solid && swatches.some((w, i) => i !== z && !w.solid && w.look === swatches[z].look)) bad.push(`swatch ${z} has the look of another part`);
      if (drawn.length === 1 ? gaps.length !== 0 || thin < 530 : gaps.length !== drawn.length * 3 || Math.min(...gaps) < 3 || Math.max(...gaps) > 6 || Math.max(...gaps) - Math.min(...gaps) > .35) bad.push(`gaps ${gaps.map(g => g.toFixed(2))}, thinnest ${thin.toFixed(1)}`);
      say(!bad.length, `${name}${bad.length ? ": " + bad.slice(0, 4).join(" | ") : ""}`);
    }
    const none = await shown(pie([0, 0]), []);
    say(!none.svg && none.text === "A pie.", `0 0 gives the text: "${none.text}"`);
    // the parser never lets a negative part through, so the drawing function alone
    say(await page.evaluate(async d => await window.__draw(d, document.createElement("div"), []) === null, pie([40, 60, -1])), "40 60 -1: the drawing function gives null");
  }

  /* == the cap of the alt text counts code points, as the server gate does: a math letter (2 UTF-16 units) is one letter == */
  if (!FAULT) for (const [what, letter, n, ok] of [["math", "\u{1D44E}", 100, true], ["math", "\u{1D44E}", 160, true], ["math", "\u{1D44E}", 161, false], ["plain", "x", 160, true], ["plain", "x", 161, false]]) {
    const r = await page.evaluate(async p => { const errors = window.__render(p); for (let i = 0; i < (errors.length ? 0 : 100) && !document.querySelector(".vw-fig svg"); i++) await new Promise(r => setTimeout(r, 10)); return { errors, svg: !!document.querySelector(".vw-fig svg") }; }, `root = View([d])\nd = Diagram("", ${JSON.stringify(letter.repeat(n))}, [], ${JSON.stringify(pie([70, 30]))})`);
    say(r.svg === ok && (ok ? !r.errors.length : /alt: \d+ > 160 chars/.test(r.errors.join())), `alt of ${n} ${what} letters: ${r.svg ? "drawn" : "empty place " + r.errors.join()}`);
  }

  /* == two pies on one page == */
  const two = async how => {
    const pies = await page.evaluate(readPies), ids = pies.flatMap(p => p.ids), twice = ids.filter((d, i) => ids.indexOf(d) !== i), foreign = pies.flatMap(p => p.foreign);
    say(pies.length === 2 && ids.length > 0 && !twice.length && !foreign.length, `two pies ${how}: ${ids.length} pattern ids, ${twice.length} twice, ${foreign.length} taken from the other pie`);
  };
  const sameId = () => page.evaluate(() => { const [a, b] = document.querySelectorAll(".vw-fig svg"), A = [...a.querySelectorAll("pattern")]; b.querySelectorAll("pattern").forEach((p, i) => { if (!A[i]) return; const old = p.id; p.id = A[i].id; b.querySelectorAll("[fill^=url],[stroke^=url]").forEach(e => { for (const k of ["fill", "stroke"]) if (e.getAttribute(k) === `url(#${old})`) e.setAttribute(k, `url(#${p.id})`); }); }); });
  await draw([pie(VALUES[5]), []], [pie(VALUES[3]), [NAMES[2], NAMES[0]]]);
  if (FAULT === "sameid") await sameId(); await two("in one reply");
  // two draws started without waiting for each other, both on the page only when both are done
  await page.evaluate(async ([a, b]) => { const m = document.getElementById("mount"), hosts = [a, b].map(() => Object.assign(document.createElement("div"), { className: "vw-fig" })); m.replaceChildren(...hosts); const svgs = await Promise.all([a, b].map((d, i) => window.__draw(d, hosts[i], []))); svgs.forEach((s, i) => s && hosts[i].append(s)); }, [pie(VALUES[5]), pie(VALUES[4])]);
  if (FAULT === "sameid") await sameId(); await two("drawn at the same moment");
  say(!errs.length, `page errors: ${errs.length}${errs.length ? " " + errs.join(" | ") : ""}`);
} catch (e) { say(false, `stopped: ${e.message || e}`); } finally { await browser.close(); srv.close(); }
process.exit(fails ? 1 : 0);
