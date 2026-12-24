// KIND-TOUCH: two pie parts that touch never have the same look, in any state (Tony, Dec 23: "note that for our C/I testcase").
// Real views.js + kind-pie.js, 2 to 5 parts: rest, each part asked, each pair (asked i, second j). Look = marks + turn of the pattern, or the
// solid colour; two solid colours closer than 3 : 1 count as the same. Also: all gaps of a pie equal, a thin part stays visible, and two pies
// on one page (drawn one after the other AND at the same moment) each use only their own patterns.
// Usage: node tests/kind-touch.pw.mjs [--fault samecolour | --fault sameid]   (a fault is planted in the page after the drawing: must be red)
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
if (FI >= 0 && !["samecolour", "sameid"].includes(FAULT)) { console.error("unknown fault, use samecolour | sameid"); process.exit(2); }
const NAMES = ["Units", "Sign", "Moles", "Vector", "Rounding"], VALUES = { 2: [70, 30], 3: [55, 30, 15], 4: [45, 30, 15, 10], 5: [40, 25, 15, 12, 8] };
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/client/answer/drill_core/app.css"><link rel="stylesheet" href="/client/cluck/openui_views/views.css">
<style>html,body{margin:0}</style></head><body class="ai-skin ai-box"><div class="vw" id="mount"></div><script type="module">
import { render } from "/client/cluck/openui_views/views.js"; import drawPie from "/client/cluck/openui_views/kind-pie.js"; window.__draw = drawPie;
window.__render = p => { const m = document.getElementById("mount"); m.replaceChildren(); return render(p, m, {}).errors.map(e => String(e.message || e)); }; window.__ready = true;</script></body></html>`;
const MIME = { ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json" };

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
