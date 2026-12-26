#!/usr/bin/env node
// figure-relative.probe.mjs — CI gate probe for the relative-size rule (Tony Dec 21 2026 07:04/07:05 PST,
// rows TQ-453EB3 / TQ-4DC3F3; handout HANDOUT-mermaid-gate STEP 3).
//
// What it checks:
//  1. the 4 figure sources (views.js, views.css, figstyle.js, figstyle.css): no `px` literals and no bare pixel
//     constants in figure drawing code/CSS declarations (border-radius radii follow tests/views-style.test.mjs).
//  2. Playwright on a LOCAL serve.py build: renders the nonvisual fixture tests/fixtures/figure-relative.json,
//     sets the root font size to 200%, and asserts a diagram label's height ratio >= 1.9 at 1280 and 390.
//     The allow-list is tests/fixtures/figure-relative.allowlist.json (Geometry and Graph as on main, TODO row TQ-453EB3);
//     anything else that fails turns the job RED.
//  3. Gallery contrast (TQ-4DD714): opens figure-gallery.html and asserts every rendered SVG text/fill pair
//     and gallery chrome text has >= 4.5:1 WCAG contrast at 1280x900 and 390x844.
//
// Usage: node tests/figure-relative.probe.mjs
// The probe starts its own `python3 server/http_server/serve.py <free port>` and kills it in finally.

import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { freePort, serverUp } from "./lib/boot.mjs";
import { launchBrowser } from "./pw-browser.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURE = join(ROOT, "tests", "fixtures", "figure-relative.json");
const ALLOWLIST = join(ROOT, "tests", "fixtures", "figure-relative.allowlist.json");
const FIGURE_SOURCES = [
  "client/cluck/openui_views/views.js",
  "client/cluck/openui_views/views.css",
  "client/cluck/openui_views/figstyle.js",
  "client/cluck/openui_views/figstyle.css",
  ...["flow", "layout", "mind", "pie", "seq", "state", "time"].map(n => `client/cluck/openui_views/kind-${n}.js`),
];
const RADII = new Set(["2px", "3px", "4px", "6px", "8px", "10px", "12px", "16px"]);
const LENGTH_PROPS = new Set([
  "width", "min-width", "max-width", "height", "min-height", "max-height",
  "font-size", "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
  "gap", "row-gap", "column-gap", "top", "right", "bottom", "left", "inset",
  "border-width", "border-top-width", "border-right-width", "border-bottom-width", "border-left-width",
  "letter-spacing", "word-spacing", "outline-offset",
]);

const rd = (p) => readFileSync(join(ROOT, p), "utf8");

/** Strip JS comments, preserving strings/templates. */
function stripJsComments(src) {
  let out = "", i = 0, q = null, esc = false;
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (q) {
      out += c;
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === q) q = null;
      i++;
    } else if (c === '"' || c === "'" || c === "`") {
      q = c; out += c; i++;
    } else if (c === "/" && n === "/") {
      while (i < src.length && src[i] !== "\n") i++;
    } else if (c === "/" && n === "*") {
      i += 2;
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) i++;
      i += 2;
    } else {
      out += c; i++;
    }
  }
  return out;
}

/** Parse CSS declarations with their selector (comments already stripped). */
function cssDecls(src) {
  const out = [], stack = [];
  let buf = "";
  const flush = () => {
    const d = buf.trim(), k = d.indexOf(":");
    if (k > 0 && stack.length) out.push({ sel: stack.at(-1), prop: d.slice(0, k).trim().toLowerCase(), value: d.slice(k + 1).trim() });
  };
  for (const ch of src) {
    if (ch === "{") { stack.push(buf.trim()); buf = ""; }
    else if (ch === "}") { flush(); stack.pop(); buf = ""; }
    else if (ch === ";") { flush(); buf = ""; }
    else buf += ch;
  }
  return out;
}

function scanFigureSources() {
  const errors = [];
  for (const file of FIGURE_SOURCES) {
    const base = file.split("/").pop();
    if (file.endsWith(".js")) {
      const raw = rd(file);
      const js = stripJsComments(raw);
      if (base.startsWith("kind-") && /vector-effect/i.test(js)) errors.push(`${base} forbids vector-effect in a kind figure`);

      // 1a. px units in every JS figure source (variable named `px` is not a unit).
      const jsPx = [...js.matchAll(/(?:\d*\.?\d+px\b|\$\{[^}]+\}px\b|\bpx\s*[)};])/g)].map((m) => m[0]);
      const jsQuotePx = [...js.matchAll(/["'`]px["'`]/g)].map((m) => m[0]);
      for (const hit of [...jsPx, ...jsQuotePx]) errors.push(`${base} px literal: ${hit}`);

      // 1b. bare pixel constants in the figure drawing code: views.js §figure-marks/§doodle slices, figstyle.js whole library.
      let figCode = js;
      if (file === "client/cluck/openui_views/views.js") {
        const figStart = raw.indexOf("// == §figure-marks ==");
        const l0Start = raw.indexOf("// == §l0 ==");
        const doodleStart = raw.indexOf("// == §doodle ==");
        figCode = stripJsComments([
          figStart >= 0 && l0Start > figStart ? raw.slice(figStart, l0Start) : "",
          doodleStart >= 0 ? raw.slice(doodleStart) : "",
        ].join("\n"));
      }
      for (const m of figCode.matchAll(/\b(?:style|cssText)\s*[:=]\s*(["'`])([^"'`]*)\1/g)) {
        const css = m[2];
        if (/(?:\d*\.?\d+px\b|\b(?:width|height|font-size|margin|padding|gap)\s*:\s*-?\d*\.?\d+\s*(?:;|$))/.test(css)) {
          errors.push(`${base} figure inline style pixel constant: ${css.slice(0, 80)}`);
        }
      }
      for (const m of figCode.matchAll(/\b(?:width|height|fontSize|minWidth|maxWidth|minHeight|maxHeight|font-size)\s*:\s*["']?\d*\.?\d+["']?\s*(?:[,;}])/g)) {
        errors.push(`${base} figure bare pixel constant: ${m[0].trim()}`);
      }
    } else if (file.endsWith(".css")) {
      // 1c. px literals and bare pixel constants in every CSS figure source.
      let src = rd(file).replace(/\/\*[\s\S]*?\*\//g, "");
      // one named exception, accepted once, in views.css: a comparison with the browser's default text size, not a size
      if (file === "client/cluck/openui_views/views.css") src = src.replace("--vw-step: calc((1rem - 16.5px) * 9999)", "--vw-step: 0");
      for (const d of cssDecls(src)) {
        const px = d.value.match(/\d*\.?\d+px\b/g) || [];
        for (const v of px) {
          if (!(d.prop === "border-radius" && RADII.has(v))) errors.push(`${base} ${d.sel} { ${d.prop}: ${d.value} } px literal ${v}`);
        }
        if (LENGTH_PROPS.has(d.prop) && /^-?\d*\.?\d+$/.test(d.value) && d.value !== "0") {
          errors.push(`${base} ${d.sel} { ${d.prop}: ${d.value} } bare pixel constant (unit missing)`);
        }
      }
    }
  }
  return { errors, sources: FIGURE_SOURCES };
}

const GALLERY_PATH = "/client/cluck/openui_views/figure-gallery.html";
const GALLERY_VIEWPORTS = [[1280, 900], [390, 844]];
const CONTRAST_MIN = 4.5;

function srgbChannel(v) {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(c) {
  return 0.2126 * srgbChannel(c.r) + 0.7152 * srgbChannel(c.g) + 0.0722 * srgbChannel(c.b);
}

function contrastRatio(a, b) {
  const la = relativeLuminance(a), lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function compositeOver(fg, bg) {
  const a = fg.a ?? 1;
  if (a >= 1) return fg;
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
}

function rgbText(c) {
  return `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;
}

/* Runs in the page: collect every rendered text/fill pair with colours resolved via CSS computed values,
   RGB/color(srgb ...) parsing and canvas fallback. */
function collectGalleryPairsInPage() {
  const parseColor = (input) => {
    const text = String(input || "").trim();
    if (!text) return null;
    let m = text.match(/^color\(\s*srgb\s+([^)]+)\)$/i);
    if (m) {
      const parts = m[1].trim().split(/[\s/]+/).filter(Boolean);
      if (parts.length >= 3) {
        const chan = (p) => (p.endsWith("%") ? parseFloat(p) * 2.55 : parseFloat(p) * 255);
        const alpha = parts[3] === undefined ? 1 : (parts[3].endsWith("%") ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]));
        const r = chan(parts[0]), g = chan(parts[1]), b = chan(parts[2]);
        if ([r, g, b, alpha].every(Number.isFinite)) return { r, g, b, a: alpha };
      }
    }
    m = text.match(/^rgba?\(([^)]+)\)$/i);
    if (m) {
      const parts = m[1].trim().replace(/\//g, " / ").split(/[\s,/]+/).filter(Boolean);
      if (parts.length >= 3) {
        const chan = (p) => (p.endsWith("%") ? parseFloat(p) * 2.55 : parseFloat(p));
        const alpha = parts[3] === undefined ? 1 : (parts[3].endsWith("%") ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]));
        const r = chan(parts[0]), g = chan(parts[1]), b = chan(parts[2]);
        if ([r, g, b, alpha].every(Number.isFinite)) return { r, g, b, a: alpha };
      }
    }
    m = text.match(/^#([0-9a-f]{3,8})$/i);
    if (m) {
      const h = m[1];
      const expand = (x) => parseInt(x.length === 1 ? x + x : x, 16);
      if (h.length === 3 || h.length === 4) {
        return { r: expand(h[0]), g: expand(h[1]), b: expand(h[2]), a: h.length === 4 ? expand(h[3]) / 255 : 1 };
      }
      if (h.length === 6 || h.length === 8) {
        return {
          r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16),
          a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
        };
      }
    }
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#101010";
    ctx.fillStyle = text;
    if (typeof ctx.fillStyle !== "string" || ctx.fillStyle.toLowerCase() === "#101010") return null;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
  };

  const isRendered = (el) => {
    const st = getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  const pageBackground = (el) => {
    let node = el;
    while (node && node.nodeType === 1) {
      const raw = getComputedStyle(node).backgroundColor;
      const parsed = parseColor(raw);
      if (parsed && (parsed.a ?? 1) > 0) return { raw, parsed };
      node = node.parentElement;
    }
    return null;
  };

  const main = document.querySelector(".fig2");
  if (!main) return { error: "gallery .fig2 root missing", pairs: [], errors: [] };
  const pairs = [];
  const errors = [];

  for (const el of main.querySelectorAll("svg text")) {
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (!text || !isRendered(el)) continue;
    const cs = getComputedStyle(el);
    const fgRaw = cs.fill;
    const card = el.closest(".fig2-card");
    const figure = card?.getAttribute("data-figure") || card?.querySelector("svg")?.getAttribute("aria-label") || "figure";
    let bgRaw, bgSource;
    if (el.classList.contains("fig2-knock")) {
      const mark = el.closest(".fig2-mark");
      const shape = mark?.querySelector(".fig2-node-fill, .fig2-diamond-fill") || null;
      if (!shape) {
        errors.push(`figure=${figure} text=${JSON.stringify(text)}: knock label has no node/diamond fill shape in its .fig2-mark group`);
        continue;
      }
      bgRaw = getComputedStyle(shape).fill;
      bgSource = "shape";
    } else if (card) {
      bgRaw = getComputedStyle(card).backgroundColor;
      bgSource = "card";
    } else {
      const bg = pageBackground(el);
      bgRaw = bg?.raw || "";
      bgSource = "page";
    }
    const fg = parseColor(fgRaw), bg = parseColor(bgRaw);
    if (!fg || !bg) {
      errors.push(`figure=${figure} text=${JSON.stringify(text)}: unresolved color fg=${fgRaw} bg=${bgRaw}`);
      continue;
    }
    pairs.push({ kind: "svg", figure, selector: el.getAttribute("class") || "svg text", text, fgRaw, bgRaw, bgSource, fg, bg });
  }

  for (const el of main.querySelectorAll(".fig2-gallery-title, .fig2-gallery-lede, .fig2-gallery-caption")) {
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (!text || !isRendered(el)) continue;
    const cs = getComputedStyle(el);
    const fgRaw = cs.color;
    const bg = pageBackground(el);
    if (!bg) {
      errors.push(`chrome=${el.className} text=${JSON.stringify(text)}: no page background found`);
      continue;
    }
    const fg = parseColor(fgRaw);
    if (!fg) {
      errors.push(`chrome=${el.className} text=${JSON.stringify(text)}: unresolved color ${fgRaw}`);
      continue;
    }
    pairs.push({ kind: "chrome", figure: null, selector: "." + String(el.className || el.tagName.toLowerCase()).trim().replace(/\s+/g, "."), text, fgRaw, bgRaw: bg.raw, bgSource: "page", fg, bg: bg.parsed });
  }

  return { pairs, errors };
}

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="/client/answer/drill_core/app.css">
<link rel="stylesheet" href="/client/cluck/openui_views/views.css">
<style>html,body{margin:0;padding:0}body{padding:1rem;box-sizing:border-box}
#host{width:min(100%,420px);padding:1rem;box-sizing:border-box;margin:0 auto}</style></head>
<body class="ai-box"><div id="host"><div class="vw" id="mount"></div></div>
<script type="module">
import { render } from "/client/cluck/openui_views/views.js";
window.__renderFigure = (program) => {
  const mount = document.getElementById("mount");
  mount.replaceChildren();
  const h = render(program, mount, {});
  return { errors: (h.errors || []).map(e => ({ code: e.code || null, message: String(e.message || e) })) };
};
window.__figReady = true;
</script></body></html>`;

async function main() {
  const fixture = JSON.parse(readFileSync(FIXTURE, "utf8"));
  const allowDoc = JSON.parse(readFileSync(ALLOWLIST, "utf8"));
  const allow = new Set(allowDoc.figures || []);
  const minGrowth = fixture.labelMinGrowth ?? 1.9;
  const todo = allowDoc.TODO || "TQ-453EB3";
  let bad = 0;
  const fail = (msg) => { bad++; console.log(`FAIL ${msg}`); };
  const ok = (msg) => console.log(`PASS ${msg}`);
  const allowMsg = (msg) => console.log(`ALLOW ${msg}`);

  console.log(`figure-relative: sources=${FIGURE_SOURCES.join(",")} fixture=${fixture.figures.length} figures minGrowth=${minGrowth} allowlist=${[...allow].join(",") || "none"} TODO=${todo}`);

  // 1) source scan
  const scan = scanFigureSources();
  if (scan.errors.length) for (const e of scan.errors) fail(e);
  else ok(`source-scan ${FIGURE_SOURCES.length} files: 0 px literals, 0 bare pixel constants`);

  // 2) Playwright local build
  const port = await freePort();
  const BASE = `http://127.0.0.1:${port}`;
  const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(port)], {
    env: { ...process.env, CLUCK_VIEWS: "1", CLUCK_LIVE_FIGS: "1" },
    stdio: "ignore",
  });
  const killSrv = () => { try { srv.kill("SIGTERM"); } catch { /* already gone */ } };
  process.on("exit", killSrv);
  process.on("SIGINT", () => { killSrv(); process.exit(130); });

  const require = createRequire(import.meta.url);
  let pw;
  try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

  let browser;
  try {
    await serverUp(BASE);
    const launchOpts = { args: ["--no-sandbox"] };
    if (process.env.FIGURE_RELATIVE_EXECUTABLE) launchOpts.executablePath = process.env.FIGURE_RELATIVE_EXECUTABLE;
    browser = await launchBrowser(pw, launchOpts);
    for (const [w, hgt] of fixture.viewports || [[1280, 900], [390, 844]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: hgt }, serviceWorkers: "block" });
      const page = await ctx.newPage();
      const errs = [];
      page.on("pageerror", (e) => errs.push(String(e.message || e)));
      await page.route(BASE + "/__figure_relative__.html", (r) => r.fulfill({ contentType: "text/html", body: PAGE }));
      await page.goto(BASE + "/__figure_relative__.html", { waitUntil: "load" });
      await page.waitForFunction(() => window.__figReady === true, null, { timeout: 10000 });
      if (errs.length) fail(`w${w} page-errors: ${errs.join(" ; ").slice(0, 200)}`);
      for (const fig of fixture.figures) {
        const r = await page.evaluate(async (program) => {
          const mount = document.getElementById("mount");
          mount.replaceChildren();
          document.documentElement.style.fontSize = "";
          const out = window.__renderFigure(program);
          await document.fonts.ready;
          await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
          const root = mount.querySelector(".vw-slot.on > *") || mount.firstElementChild;
          if (!root) return { ...out, missing: "no figure root" };
          const pick = () => {
            const svgTexts = [...root.querySelectorAll("svg text")].filter((t) => t.textContent.trim() && t.getBoundingClientRect().height > 0);
            const cap = [...root.querySelectorAll("figcaption")].filter((t) => t.getBoundingClientRect().height > 0);
            const el = svgTexts[0] || cap[0];
            if (!el) return null;
            const b = el.getBoundingClientRect();
            return { text: (el.textContent || "").trim().slice(0, 24), tag: el.tagName.toLowerCase(), h: b.height, box: { x: b.x, y: b.y, w: b.width, h: b.height } };
          };
          const a = pick();
          if (!a) return { ...out, missing: "no diagram label found" };
          document.documentElement.style.fontSize = "200%";
          await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
          const b = pick();
          document.documentElement.style.fontSize = "";
          if (!b || !a.h) return { ...out, missing: "label vanished at 200%" };
          return { ...out, label: a.text, tag: a.tag, h100: +a.h.toFixed(3), h200: +b.h.toFixed(3), ratio: +(b.h / a.h).toFixed(3) };
        }, fig.program);
        const tag = `${fig.name}@w${w}`;
        if (r.errors?.length) { fail(`${tag} render-errors ${JSON.stringify(r.errors)}`); continue; }
        if (r.missing) { fail(`${tag} ${r.missing}`); continue; }
        if (r.ratio >= minGrowth) ok(`${tag} label="${r.label}" (${r.tag}) h100=${r.h100} h200=${r.h200} growth=${r.ratio} >= ${minGrowth}`);
        else if (allow.has(fig.name)) allowMsg(`${tag} label="${r.label}" growth=${r.ratio} < ${minGrowth} (existing figure allow-listed TODO ${todo})`);
        else fail(`${tag} label="${r.label}" growth=${r.ratio} < ${minGrowth} (NEW figure; not in allow-list ${ALLOWLIST.replace(ROOT + "/", "")})`);
      }
      if (errs.length) fail(`w${w} page-errors after figures: ${errs.join(" ; ").slice(0, 200)}`);
      await ctx.close();
    }

    // 3) gallery contrast (TQ-4DD714)
    for (const [w, hgt] of GALLERY_VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: w, height: hgt }, serviceWorkers: "block" });
      try {
        const page = await ctx.newPage();
        const errs = [];
        page.on("pageerror", (e) => errs.push(String(e.message || e)));
        await page.goto(BASE + GALLERY_PATH, { waitUntil: "load" });
        await page.waitForFunction(() => document.documentElement.dataset.ready === "1", null, { timeout: 10000 });
        const res = await page.evaluate(collectGalleryPairsInPage);
        if (errs.length) fail(`gallery w${w} page-errors: ${errs.join(" ; ").slice(0, 200)}`);
        if (res.error) { fail(`gallery-contrast w${w} ${res.error}`); continue; }
        for (const e of res.errors || []) fail(`gallery-contrast w${w} ${e}`);
        let badPairs = 0, minRatio = Infinity;
        for (const pair of res.pairs) {
          const fg = compositeOver(pair.fg, pair.bg);
          const ratio = contrastRatio(fg, pair.bg);
          if (ratio < minRatio) minRatio = ratio;
          if (ratio < CONTRAST_MIN) {
            badPairs++;
            const where = pair.kind === "svg"
              ? `figure=${pair.figure} text=${JSON.stringify(pair.text)} fg=${rgbText(pair.fg)} bg=${rgbText(pair.bg)} (${pair.bgSource})`
              : `chrome=${pair.selector} text=${JSON.stringify(pair.text)} color=${rgbText(pair.fg)} bg=${rgbText(pair.bg)} (page)`;
            fail(`gallery-contrast w${w} ${where} ratio=${ratio.toFixed(2)} < ${CONTRAST_MIN}`);
          }
        }
        if (!res.pairs.length) fail(`gallery-contrast w${w} no rendered text/fill pairs found`);
        else if (!badPairs) ok(`gallery-contrast w${w} ${res.pairs.length} text/fill pairs >= ${CONTRAST_MIN} (min=${minRatio.toFixed(2)})`);
      } catch (e) {
        fail(`gallery-contrast w${w} crashed: ${e.message || e}`);
      } finally {
        await ctx.close();
      }
    }

    if (!fixture.figures.length) fail("fixture has no figures");
  } finally {
    try { await browser?.close(); } catch { /* */ }
    killSrv();
  }
  if (bad) { console.log(`FAIL figure-relative bad=${bad}`); process.exit(1); }
  console.log("PASS figure-relative all checks green");
}

export { scanFigureSources };

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(`FAIL figure-relative crashed: ${e.stack || e}`); process.exit(1); });
}
