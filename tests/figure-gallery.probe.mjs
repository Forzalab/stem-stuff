// FIGURE-GALLERY: figure-gallery.html shows the three drawings Tony picked. Each is laid over its reference (kind-mock/ref-State-rest,
// kind-mock/ref-Flowchart-rest, gallery-mock/ref-Wardley) at 390 and 1280, 2x, at the same place on the screen; rules of kind-pixel.pw.mjs
// (>3 flat / >40 edge = wrong, 0 allowed). Each drawing has the size in SIZES (the reference is laid at the
// drawing's own size, so pixels alone can not tell). Also: case text and parsed data = cases.mjs, node colours, Wardley geometry.
// Usage: node tests/figure-gallery.probe.mjs [--fault state|flowchart|wardley] [--shots <dir>]   (fault: one node 2 units off in the served copy, must be red)
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { freePort, serverUp } from "./lib/boot.mjs";
import { CASES, gatePrograms } from "./fixtures/kind-mock/cases.mjs";
process.env.PW_TRACE = "0";
const { launchBrowser } = await import("./pw-browser.mjs");
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), read = p => fs.readFileSync(path.join(ROOT, p), "utf8");
const V = "client/cluck/openui_views/", GALLERY = V + "figure-gallery.html";
const REFS = { state: "kind-mock/ref-State-rest.svg", flowchart: "kind-mock/ref-Flowchart-rest.svg", wardley: "gallery-mock/ref-Wardley.svg" };
// wanted size in CSS px, [width, height]: viewBox (420 x 246, 262, 248) / 20 = rem (figstyle.css); root font 16 px at 390, 16.381 px at 1280 (app.css)
const SIZES = { 390: { state: [336, 196.8], flowchart: [336, 209.6], wardley: [336, 198.4] }, 1280: { state: [344, 201.5], flowchart: [344, 214.6], wardley: [344, 203.1] } };
const FAULTS = { state: [V + "kind-state.js", "x: 110, y: 30", "x: 112, y: 30"], flowchart: [V + "kind-flow.js", "{ n: u, x: 146", "{ n: u, x: 148"], wardley: [GALLERY, '"type": "bead", "x": 205.9', '"type": "bead", "x": 207.9'] };
const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1] || ""; };
const FAULT = arg("--fault"), SHOTS = arg("--shots");
if (FAULT !== null && !FAULTS[FAULT]) { console.error("unknown fault, use " + Object.keys(FAULTS).join(" | ")); process.exit(2); }
let fails = 0;
const say = (ok, text) => { if (!ok) fails++; process.stdout.write(`${ok ? "PASS" : "FAIL"} ${text}\n`); };

const figures = JSON.parse(/id="fig-fixtures">([\s\S]*?)<\/script>/.exec(read(GALLERY))[1]).figures;
say(figures.map(f => f.id).join() === Object.keys(REFS).join(), `gallery holds ${figures.map(f => f.id).join(", ")}`);
const programs = gatePrograms();
for (const f of figures.filter(x => x.case)) {
  const i = CASES.findIndex(c => c.id === f.case), c = CASES[i];
  say(!!c && c.src === f.source && c.alt === f.alt && programs[i].includes(JSON.stringify(f.data)), `${f.id}: text and parsed data are those of ${f.case}`);
}

// runs in the page: numbers of the drawings, in viewBox units
function measure() {
  const num = (e, a) => +e.getAttribute(a), svg = id => document.querySelector(`[data-figure="${id}"] svg`), out = { nodes: [], cut: [] };
  for (const id of ["state", "flowchart"]) for (const r of svg(id).querySelectorAll("rect, path[stroke-width='8']")) out.nodes.push([getComputedStyle(r).fill, getComputedStyle(r.nextElementSibling || r.parentNode.nextElementSibling).fill]);
  // ink of each word (canvas metrics, not the taller line box), turned with the word, against the viewBox
  const cx = document.createElement("canvas").getContext("2d");
  for (const t of document.querySelectorAll("#figures svg text")) {
    const cs = getComputedStyle(t), size = num(t, "font-size"), v = t.ownerSVGElement.viewBox.baseVal, m = t.transform.baseVal.consolidate()?.matrix ?? new DOMMatrix();
    cx.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`;
    const k = cx.measureText(t.textContent), len = t.getComputedTextLength(), left = num(t, "x") - (cs.textAnchor === "middle" ? len / 2 : cs.textAnchor === "end" ? len : 0), y = num(t, "y");
    for (const [px, py] of [[left, y - k.actualBoundingBoxAscent], [left + len, y + k.actualBoundingBoxDescent]]) {
      const X = m.a * px + m.c * py + m.e, Y = m.b * px + m.d * py + m.f;
      if (X < 0 || Y < 0 || X > v.width || Y > v.height) { out.cut.push(t.textContent); break; }
    }
  }
  out.rings = svg("state").querySelectorAll("circle").length; out.words = [...svg("state").querySelectorAll("text")].map(t => t.textContent);
  const w = svg("wardley"), rule = [...w.querySelectorAll(".fig2-edge-guide")].find(l => num(l, "y1") === num(l, "y2"));
  out.boxes = w.querySelectorAll("rect, polygon").length;
  out.rule = num(rule, "y1"); out.drops = [...w.querySelectorAll(".fig2-edge-drop")].map(l => Math.max(num(l, "y1"), num(l, "y2")));
  out.beads = [...w.querySelectorAll(".fig2-bead-fill")].map(b => ({ x: num(b, "cx"), y: num(b, "cy"), r: num(b, "r") }));
  const names = [...w.querySelectorAll("text[font-size='20']:not([transform])")];
  out.offsets = out.beads.map((b, i) => +(num(names[i], "x") - b.x - b.r).toFixed(2));
  return out;
}
async function diff(page, a, b) {
  return page.evaluate(async ([a, b]) => {
    const load = async s => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext("2d"); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height); };
    const p = await load(a), q = await load(b), W = p.width, H = p.height, P = p.data, Q = q.data;
    if (q.width !== W || q.height !== H) return { n: -1 };
    const edge = (X, Y, c) => { let lo = 255, hi = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const u = X + i, v = Y + j; if (u < 0 || v < 0 || u >= W || v >= H) continue; const z = P[(v * W + u) * 4 + c]; lo = Math.min(lo, z); hi = Math.max(hi, z); } return hi - lo > 40; };
    let n = 0, any = 0, at = null;
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      let bad = false, off = false;
      for (let c = 0; c < 3; c++) { const d = Math.abs(P[(Y * W + X) * 4 + c] - Q[(Y * W + X) * 4 + c]); if (d) off = true; if (d > 3 && (d > 40 || !edge(X, Y, c))) bad = true; }
      if (off) any++; if (bad) { n++; at ||= [X, Y]; }
    }
    return { n, any, at };
  }, [a, b]);
}

const port = await freePort(), BASE = `http://127.0.0.1:${port}`;
const srv = spawn("python3", [path.join(ROOT, "server/http_server/serve.py"), String(port)], { cwd: ROOT, stdio: "ignore" });
let browser;
try {
  await serverUp(BASE);
  browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
  for (const [width, height] of [[390, 844], [1280, 800]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, serviceWorkers: "block" }), page = await ctx.newPage(), ref = await ctx.newPage(), errs = [];
    page.on("pageerror", e => errs.push(e.message));
    if (FAULT) {
      const [file, from, to] = FAULTS[FAULT], text = read(file); if (!text.includes(from)) throw new Error(`fault ${FAULT}: text not found`);
      await page.route("**/" + file, r => r.fulfill({ contentType: file.endsWith(".js") ? "text/javascript" : "text/html", body: text.replace(from, to) }));
    }
    await page.goto(`${BASE}/${GALLERY}`); await page.waitForFunction(() => document.documentElement.dataset.ready === "1", null, { timeout: 10000 });
    // the shadow filter of the card redraws its content in a layer of its own and softens edges differently: off while the drawings are compared
    await page.addStyleTag({ content: ".fig2 .fig2-card { filter: none; }" });
    say(!errs.length, `${width}: no page error ${errs.join(" | ")}`);
    await ref.setContent(`<style>${read("tests/fixtures/kind-mock/fonts.css")}</style><style>body{margin:0;background:#1e1813}svg{position:absolute;display:block}</style><div></div>`);
    for (const [id, file] of Object.entries(REFS)) {
      const el = page.locator(`[data-figure="${id}"] svg`); await el.scrollIntoViewIfNeeded();
      const q = await el.boundingBox(), [w, h] = SIZES[width][id];
      say(Math.abs(q.width - w) <= .5 && Math.abs(q.height - h) <= .5, `${id} ${width}: size ${q.width.toFixed(1)}x${q.height.toFixed(1)}, wanted ${w}x${h}`);
      const clip = { x: Math.ceil(q.x), y: Math.ceil(q.y), width: Math.floor(q.width) - 1, height: Math.floor(q.height) - 1 };
      await ref.evaluate(async ({ svg, q }) => {
        document.querySelector("div").innerHTML = svg; Object.assign(document.querySelector("svg").style, { left: q.x + "px", top: q.y + "px", width: q.width + "px" });
        await document.fonts.load('530 16px "Space Grotesk"'); await document.fonts.ready; await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));
      }, { svg: read("tests/fixtures/" + file), q });
      const mine = (await page.screenshot({ clip })).toString("base64"), mock = (await ref.screenshot({ clip })).toString("base64"), d = await diff(ref, mock, mine);
      say(d.n === 0, `${id} ${width}: ${d.n} wrong pixels (${d.any} differ at all)${d.at ? `, first at ${d.at}` : ""}, ${q.width.toFixed(1)}x${q.height.toFixed(1)}`);
      if (SHOTS) {
        const pair = await ctx.newPage(); await pair.setViewportSize({ width: clip.width * 2 + 24, height: clip.height });
        await pair.setContent(`<style>body{margin:0;display:flex;gap:24px;background:#fff}img{width:${clip.width}px}</style><img src="data:image/png;base64,${mock}"><img src="data:image/png;base64,${mine}">`);
        await pair.screenshot({ path: path.join(SHOTS, `pair-${id}-${width}.png`) }); await pair.close();
      }
    }
    const m = await page.evaluate(measure), fill = [...new Set(m.nodes.map(n => n.join(" / ")))];
    say(m.nodes.length === 8 && fill.join() === "rgb(51, 41, 31) / rgb(243, 236, 227)", `${width}: ${m.nodes.length} plain nodes, fill / text ${fill.join(" ; ")}`);
    say(m.rings === 5 && m.words.length === 6, `${width}: State start and end are rings without a word (${m.rings} circles, words ${m.words.join(", ")})`);
    say(!m.cut.length, `${width}: no label is cut ${m.cut.join()}`);
    say(m.boxes === 0 && m.beads.length === 4 && m.beads.every((b, i) => !i || (b.x > m.beads[i - 1].x && b.y > m.beads[i - 1].y)), `${width}: Wardley = 4 beads, no box, each lower and further right (${m.beads.map(b => `${b.x},${b.y}`).join("  ")})`);
    say(m.drops.length === 4 && m.drops.every(y => Math.abs(y - m.rule) <= .5), `${width}: 4 drops end on the bottom rule at ${m.rule} (${m.drops.join(", ")})`);
    say(new Set(m.offsets).size === 1, `${width}: label offsets from the bead ${m.offsets.join(", ")}`);
    await ctx.close();
  }
} finally { await browser?.close(); srv.kill(); }
process.exit(fails ? 1 : 0);
