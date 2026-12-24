// KIND-PIXEL: mock ref-<Case>.svg vs the build SVG from checked reply text through the real views.js path (gate -> Diagram -> lazy
// kind-*.js), 21rem wide, root 16/32 px, 2x, rules from fix-2026-12-22/check/pixel.mjs (>3 flat / >40 edge wrong, 0 allowed).
// Mock fonts tests/fixtures/kind-mock/fonts.css; build fonts client/vendor/fonts. Also checks the fig2 token mirror line in app.css.
// Usage: node tests/kind-pixel.pw.mjs [--kinds Flowchart,State,Sequence,Mindmap,Pie,Timeline] [--self | --onepx | --fault line2to3|radius14to9|dot2|othergrey|text24to23|thickline|otherdash|plainsecond|edge|piemark]
import { createRequire } from "node:module";
import { createServer } from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { freePort } from "./lib/boot.mjs";
process.env.PW_TRACE = "0";
const { launchBrowser } = await import("./pw-browser.mjs");
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), FIX = path.join(ROOT, "tests/fixtures/kind-mock");
const hexOf = (r, g, b) => "#" + [r, g, b].map(n => n.toString(16).padStart(2, "0")).join("");
const cssTok = figTokens(fs.readFileSync(path.join(ROOT, "client/cluck/openui_views/figstyle.css"), "utf8"));
const V = Object.fromEntries(["k", "panel", "w", "m", "d", "g", "f", "acc", "ink"].map(k => [k, cssTok["--fig2-" + k]]));
const VARS = Object.entries(V).map(([k, v]) => `--${k}:${v};--fig2-${k}:${v}`).join(";");
const { CASES, gatePrograms } = await import("./fixtures/kind-mock/cases.mjs");
const FAULTS = {
  line2to3: ["Mindmap-rest", s => s.replace('stroke-width="2"', 'stroke-width="3"')], radius14to9: ["Sequence-rest", s => s.replaceAll('rx="14"', 'rx="9"')],
  dot2: ["Timeline-look-3", s => s.replaceAll('translate(126 18)', 'translate(128 18)')], othergrey: ["Timeline-look-3", s => s.replace('fill="#cfc6ba"', 'fill="#9f9386"')],
  text24to23: ["Timeline-look-3", s => s.replaceAll('font-size="24"', 'font-size="23"')], thickline: ["Timeline-look-3", s => s.replace(/(<path d="M126 [^>]*stroke=")#8a7d70(" stroke-width=")1\.4"/, '$1#ffa63e$219"')], otherdash: ["Sequence-rest", s => s.replaceAll('stroke-dasharray="8 8"', 'stroke-dasharray="2 9"')],
  plainsecond: ["Flowchart-next", s => s.replaceAll('fill="#2f470f"', 'fill="#3d571a"')],
  piemark: ["Pie-5-rest", s => s.replace('height="7.8"', 'height="6"')],
  edge: ["Flowchart-asked", s => s.replace(/(<rect[^>]*fill="#ffa63e"[^>]*)(\/>)/, '$1 stroke="#f3ece3" stroke-width="2"$2')],
};
// one wrong pixel in the picture itself (not in a ref): proves the limit really is 0
const ONEPX = process.argv.includes("--onepx");
const argv = process.argv.slice(2), SELF = argv.includes("--self"), FI = argv.indexOf("--fault"), FAULT = FI >= 0 ? argv[FI + 1] : null;
if (FAULT && !FAULTS[FAULT]) { console.error("unknown fault:", FAULT, "use", Object.keys(FAULTS).join(" | ")); process.exit(2); }
const KI = argv.indexOf("--kinds");
let KINDS = null;
if (KI >= 0) {
  const raw = argv[KI + 1];
  if (raw == null || !raw.trim() || raw.startsWith("--")) { console.error("empty --kinds, use: " + [...new Set(CASES.map(c => c.K))].join(",")); process.exit(2); }
  const names = raw.split(",").map(s => s.trim());
  if (names.some(n => !n) || names.some(n => !CASES.some(c => c.K === n))) { console.error("unknown kind in --kinds, use: " + [...new Set(CASES.map(c => c.K))].join(",")); process.exit(2); }
  KINDS = new Set(names);
}
const RUN = KINDS ? CASES.filter(c => KINDS.has(c.K)) : CASES;
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/client/answer/drill_core/app.css"><link rel="stylesheet" href="/client/cluck/openui_views/views.css">
<style>html,body{margin:0;padding:0}#mount{width:100%}</style></head><body class="ai-skin ai-box"><div class="vw" id="mount"></div><script type="module">
import { render } from "/client/cluck/openui_views/views.js"; window.__ready = true;
window.__render = p => { const m = document.getElementById("mount"); m.replaceChildren(); return render(p, m, {}).errors.map(e => String(e.message || e)); };</script></body></html>`;
const MIME = { ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".html": "text/html" };
const refText = id => fs.readFileSync(path.join(FIX, `ref-${id}.svg`), "utf8");
const faulted = (id, fault) => { const f = FAULTS[fault]; if (!f || f[0] !== id) return refText(id); const out = f[1](refText(id)); if (out === refText(id)) throw new Error(`fault ${fault} did not change ref-${id}.svg`); return out; };
function figTokens(css) { const out = {}; for (const m of String(css).matchAll(/(--fig2-[a-z0-9-]+)\s*:\s*([^;}\n]+)/g)) out[m[1]] = m[2].trim(); return out; }
let srv, BASE;
async function startServer() {
  let port; do { port = await freePort(); } while (port < 8900); BASE = `http://127.0.0.1:${port}`;
  const hdr = { "cache-control": "no-store", "access-control-allow-origin": "*" };
  srv = createServer((q, s) => {
    const u = decodeURIComponent(q.url.split("?")[0]);
    if (u === "/__kind_pixel__.html") { s.writeHead(200, { ...hdr, "content-type": "text/html" }); return s.end(PAGE); }
    const f = path.resolve(ROOT, "." + u);
    if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { ...hdr, "content-type": MIME[path.extname(f)] || "application/octet-stream" }); s.end(fs.readFileSync(f));
  });
  await new Promise((ok, no) => { srv.once("error", no); srv.listen(port, "127.0.0.1", ok); });
}
async function buildSvgs(browser, cases, progs) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }), page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(String(e.message || e)));
  await page.goto(BASE + "/__kind_pixel__.html", { waitUntil: "load" }); await page.waitForFunction(() => window.__ready === true, null, { timeout: 10000 });
  const out = {};
  for (let i = 0; i < cases.length; i++) {
    const c = cases[i], bad = await page.evaluate(p => window.__render(p), progs[i]); if (bad.length) throw new Error(`${c.K}: render error ${bad.join("; ")}`);
    await page.waitForSelector(".vw-fig svg", { timeout: 10000 });
    out[c.id] = await page.evaluate(() => document.querySelector(".vw-fig svg").outerHTML);
    if (errs.length) throw new Error(`${c.id}: page error ${errs.join(" | ")}`);
  }
  await ctx.close(); return out;
}
const cssLink = href => `<link rel="stylesheet" href="${BASE}${href}">`, BUILD_CSS = ["/client/answer/drill_core/app.css", "/client/cluck/openui_views/views.css", "/client/vendor/fonts/atkinson.css", "/client/vendor/fonts/v6-diagram.css"];
async function makePage(browser, head) {
  const page = await browser.newPage({ viewport: { width: 700, height: 900 }, deviceScaleFactor: 2 });
  await page.setContent(`${head}<div id="stage"></div>`, { waitUntil: "load" }); return page;
}
const sandbox = browser => browser.newPage({ viewport: { width: 10, height: 10 } });
async function shot(page, html, r, mock) {
  await page.evaluate(async ({ html, r, mock }) => {
    document.documentElement.style.fontSize = r + "px";
    document.getElementById("stage").innerHTML = mock ? html : `<div class="vw"><div class="vw-fig" style="--fig-w:420;width:21rem">${html}</div></div>`;
    await Promise.all([...document.fonts].map(f => f.load().catch(() => {}))); await document.fonts.ready;
    await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));
  }, { html, r, mock });
  const q = await (await page.$("svg")).boundingBox(); if (!q || !q.width || !q.height) throw new Error("svg has no box");
  const png = (await page.screenshot({ clip: { x: 0, y: 0, width: Math.ceil(q.width), height: Math.ceil(q.height) }, captureBeyondViewport: true })).toString("base64");
  return { png, w: q.width, h: q.height };
}
async function diffPng(page, A, B) {
  return page.evaluate(async ({ a, b, onepx }) => {
    const L = async s => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); return i; };
    const x = await L(a), y = await L(b), W = Math.max(x.width, y.width), H = Math.max(x.height, y.height);
    const G = i => { const c = new OffscreenCanvas(W, H).getContext("2d"); c.fillStyle = "rgb(255, 0, 255)"; c.fillRect(0, 0, W, H); c.drawImage(i, 0, 0); return c.getImageData(0, 0, W, H).data; };
    const P = G(x), Q = G(y); let n = 0; if (onepx) { const at = (Math.floor(H / 2) * W + 2) * 4; Q[at] = P[at] > 127 ? 0 : 255; }
    const edge = (S, X, Y, c) => { let lo = 255, hi = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const u = X + i, v = Y + j; if (u < 0 || v < 0 || u >= W || v >= H) continue; const z = S[(v * W + u) * 4 + c]; if (z < lo) lo = z; if (z > hi) hi = z; } return hi - lo > 40; };
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) for (let c = 0; c < 3; c++) { const d = Math.abs(P[(Y * W + X) * 4 + c] - Q[(Y * W + X) * 4 + c]); if (d > 3 && (d > 40 || !edge(P, X, Y, c))) { n++; break; } }
    return n;
  }, { a: A.png, b: B.png, onepx: ONEPX });
}
// every ref has a case and every case a ref: a drawing without its other half is never skipped silently
const refIds = fs.readdirSync(FIX).filter(f => /^ref-.+\.svg$/.test(f)).map(f => f.slice(4, -4)), caseIds = CASES.map(c => c.id);
const noCase = refIds.filter(i => !caseIds.includes(i)), noRef = caseIds.filter(i => !refIds.includes(i)), twice = caseIds.filter((c, i) => caseIds.indexOf(c) !== i), pairOk = !noCase.length && !noRef.length && !twice.length;
process.stdout.write(`${pairOk ? "PASS" : "FAIL"} refs and cases: ${refIds.length} refs, ${caseIds.length} cases${noCase.length ? ", ref without a case: " + noCase.join(",") : ""}${noRef.length ? ", case without a ref: " + noRef.join(",") : ""}${twice.length ? ", case twice: " + twice.join(",") : ""}\n`);
// the number of refs per kind is pinned: a ref deleted together with its case is red. A new ref changes its number here on purpose
const PINNED = { Flowchart: 3, State: 3, Sequence: 3, Mindmap: 26, Timeline: 9, Pie: 10 }, kindOf = id => id.split("-")[0], counted = {}; for (const i of refIds) counted[kindOf(i)] = (counted[kindOf(i)] || 0) + 1;
const wrongN = [...new Set([...Object.keys(PINNED), ...Object.keys(counted)])].filter(k => PINNED[k] !== counted[k]);
process.stdout.write(`${wrongN.length ? "FAIL" : "PASS"} number of refs per kind${wrongN.map(k => ` ${k}: ${counted[k] || 0}, pinned ${PINNED[k] || 0}`).join(",")}\n`);
if (!pairOk || wrongN.length) process.exit(1);
await startServer(); const browser = await launchBrowser(pw, { args: ["--no-sandbox"] }); let failures = 0;
try {
  const figCss = fs.readFileSync(path.join(ROOT, "client/cluck/openui_views/figstyle.css"), "utf8");
  const appCss = fs.readFileSync(path.join(ROOT, "client/answer/drill_core/app.css"), "utf8");
  const mirrorLine = appCss.split("\n").find(l => l.includes("A7 figure style base tokens") === false && l.startsWith(":root, .fig, .vw {") && l.includes("--fig2-")) || "";
  const srcTok = figTokens(figCss), mirTok = figTokens(mirrorLine);
  const tokBad = Object.keys(mirTok).filter(k => srcTok[k] !== mirTok[k]);
  const tokOk = Object.keys(mirTok).length > 0 && tokBad.length === 0; if (!tokOk) failures++;
  process.stdout.write(`${tokOk ? "PASS" : "FAIL"} fig2 token mirror: ${Object.keys(mirTok).length} tokens in app.css mirror line${tokBad.length ? " mismatch " + tokBad.join(",") : ""}\n`);
  const wantTok = { "--fig2-two": hexOf(61, 87, 26), "--fig2-two-d": hexOf(47, 71, 15), "--fig2-two-w": hexOf(243, 236, 227), "--fig2-box": hexOf(51, 41, 31), "--fig2-acc": hexOf(255, 166, 62), "--fig2-line": hexOf(138, 125, 112), "--fig2-ink": hexOf(22, 17, 13) };
  const valBad = Object.entries(wantTok).filter(([k, v]) => srcTok[k] !== v || mirTok[k] !== v).map(([k]) => k);
  if (valBad.length) failures++;
  process.stdout.write(`${valBad.length ? "FAIL" : "PASS"} fig2 token values: ${Object.keys(wantTok).length} final colours in both token lines${valBad.length ? " mismatch " + valBad.join(",") : ""}\n`);
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => { const p = path.join(dir, e.name); return e.isDirectory() ? walk(p) : [p]; });
  const clientFiles = walk(path.join(ROOT, "client"));
  const oliveChecks = [["--fig2-two", wantTok["--fig2-two"]], ["--fig2-two-d", wantTok["--fig2-two-d"]]];
  const oliveOk = oliveChecks.every(([tok, hex]) => {
    const hits = clientFiles.flatMap(f => fs.readFileSync(f, "utf8").split("\n").filter(l => l.toLowerCase().includes(hex)).map(l => ({ file: path.relative(ROOT, f), line: l })));
    return hits.length === 2 && new Set(hits.map(x => x.file)).size === 2 && hits.every(x => x.line.includes(tok));
  });
  if (!oliveOk) failures++;
  process.stdout.write(`${oliveOk ? "PASS" : "FAIL"} fig2 olive tokens only in the two --fig2-two and --fig2-two-d token lines\n`);
  const kindFiles = clientFiles.filter(f => /\/openui_views\/kind-(layout|flow|state|seq|mind|time|pie)\.js$/.test(f)), kindHex = kindFiles.flatMap(f => [...fs.readFileSync(f, "utf8").matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map(m => path.basename(f) + ":" + m[0]));
  const kindTokOk = kindFiles.length === 7 && kindFiles.every(f => /TOK\.|var\(--fig2-/.test(fs.readFileSync(f, "utf8"))) && kindHex.length === 0;
  if (!kindTokOk) failures++;
  process.stdout.write(`${kindTokOk ? "PASS" : "FAIL"} kind files use --fig2 tokens and hold no hex (${kindFiles.length} files)${kindHex.length ? " " + kindHex.join(",") : ""}\n`);
  const ALLPROGS = gatePrograms(), progs = RUN.map(c => ALLPROGS[CASES.indexOf(c)]), build = SELF || FAULT ? null : await buildSvgs(browser, RUN, progs), mockV6 = await makePage(browser, `<style>:root{${VARS}}body{margin:0;background:${V.panel}}svg{display:block;width:21rem;height:auto}</style>${cssLink("/tests/fixtures/kind-mock/fonts.css")}`);
  const buildPage = SELF || FAULT ? null : await makePage(browser, `<style>body{margin:0;background:${V.panel}}</style>${BUILD_CSS.map(cssLink).join("")}`), diffPage = await sandbox(browser);
  for (const c of RUN) {
    for (const r of [16, 32]) {
      const AHtml = FAULT ? faulted(c.id, FAULT) : refText(c.id), A = await shot(mockV6, AHtml, r, true);
      const B = SELF || FAULT ? await shot(mockV6, FAULT ? refText(c.id) : AHtml, r, true) : await shot(buildPage, build[c.id], r, false);
      const n = await diffPng(diffPage, A, B), size = Math.abs(A.w - B.w) < .6 && Math.abs(A.h - B.h) < .6, ok = !n && size; if (!ok) failures++;
      process.stdout.write(`${ok ? "PASS" : "FAIL"} ${c.id} root ${r}px: ${n} wrong pixels, size mock ${A.w.toFixed(1)}x${A.h.toFixed(1)} ${SELF || FAULT ? "mock" : "build"} ${B.w.toFixed(1)}x${B.h.toFixed(1)}\n`);
    }
  }
} finally { await browser.close(); srv?.close(); }
process.exit(failures ? 1 : 0);
