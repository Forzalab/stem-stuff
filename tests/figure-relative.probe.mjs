#!/usr/bin/env node
// figure-relative.probe.mjs — CI gate probe for the relative-size rule (Tony Dec 21 2026 07:04/07:05 PST,
// rows TQ-453EB3 / TQ-4DC3F3; handout HANDOUT-mermaid-gate STEP 3).
//
// What it checks:
//  1. figure sources of the views renderer: no `px` literals and no bare pixel constants
//     (views.js figure drawing code, views.css declarations; border-radius radii follow tests/views-style.test.mjs).
//  2. Playwright on a LOCAL serve.py build: renders the nonvisual fixture tests/fixtures/figure-relative.json,
//     sets the root font size to 200%, and asserts a diagram label's height ratio >= 1.9 at 1280 and 390.
//     Existing failing figures are listed in tests/fixtures/figure-relative.allowlist.json with TODO row
//     TQ-453EB3; anything NEW that fails turns the job RED.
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
      const src = rd(file).replace(/\/\*[\s\S]*?\*\//g, "");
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
