// The desktop page as one layout (todo 129, brain projects/calc/_files/w129/PLAN.md L1-L6): the question column and the Explain column
// (#work: the brainrot label row + videos, the notes, Cluck's card) side by side, the footer (#privacy, #ver) fixed at the foot.
//   L1 one outer scroller, the page: #work never scrolls by itself (scrollHeight == clientHeight, overflow-y not auto/scroll, a wheel over it
//      leaves its scrollTop at 0), and the page does not scroll when the question column fits the window
//   L2 the inner scrollers keep working: Cluck's log (.cl-bd) scrolls under a wheel
//   L3 the column fits the window below its top: Cluck's ask field (and the notes box) fully on screen, >= 8px (--s2) above the footer
//   L4 a tap in the welcome ladder, Cluck opening, the brainrot fold: the question column moves <= 1px; CLS outside #work <= 0.01
//   L5 nothing overlaps the footer: no toast on #privacy / #ver
//   L6 pixel diff (Tony 15:5x PT: "any significant pixel change is a redflag, there shall be no jank at all"): every tap of the welcome
//      flow (each ladder chip, the why, the answer's Check), Cluck's open, the brainrot fold: a shot right before, then +50/+150/+300/+600 ms;
//      a changed pixel (any channel > 16) outside the allowed boxes (the rows whose state changed, the tapped control; Cluck / the fold: the
//      Explain column) in a cluster > 64 px = RED. A frame that changed somewhere the last frame did not (moved and came back) = RED too.
//      The diff runs in a blank page's canvas (no Pillow / pngjs on CI); DIFF_DIR=<dir> keeps the shots + a diff PNG of every red.
// The welcome item stands in for PHYS_BQ3 (pick, sheet, fill + why, keyless num answer). Own serve.py:
//   node tests/desk-layout.pw.mjs [port]      ENGINES=chromium,firefox,webkit  SIZES=1440x900,1366x768@1.25
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./pw-browser.mjs";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
import { settled } from "./lib/wait.mjs";   // CI-ARCH D1: wait on state, not time
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8883), BASE = `http://localhost:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "desk-layout-")), BANKS = join(TMP, "banks");
const DIFF_DIR = process.env.DIFF_DIR || "";
const WLC = "PHYS_DQ1", PLAIN = "PHYS_DA1";
const sac = n => ({ title: `Desk ${n}`, tip: "Pressure = force / area.", key: "$P=F/A$\nAnswer: 4" });
const num = (code, n) => ({ code, type: "num", answer: String(n + 2), body: [{ type: "text", md: `A piston question ${n}: what is 2 + ${n}?` }], noob: { tier: 1 }, saccharine: sac(n) });
const welcome = {
  code: WLC, type: "num", answer: "3.74", tol: 0.01, welcome: true, noob: { tier: 1 }, saccharine: sac(0),
  body: [{ type: "text", md: "A $70\\ \\text{kg}$ student on the small piston of a hydraulic lift balances a $1200\\ \\text{kg}$ elephant standing on the big piston, of diameter $2.0\\ \\text{m}$. The two pistons are at the same height, so the oil pressure under both is the same. Find that pressure (in kPa, above the outside air)." }],
  repair: { steps: [
    { id: "who", label: "Which weight presses on the big piston?", kind: "pick", opts: [{ id: "a", md: "the elephant's" }, { id: "b", md: "the student's" }, { id: "c", md: "both" }], ok: "a" },
    { id: "sheet", label: "Which formula line do you use for pressure?", kind: "sheet", pool: ["PRESSURE", "DENSITY", "P_DEPTH"], ok: "PRESSURE",
      why: { q: "Why this line?", opts: ["pressure is mass per volume", "pressure is force per area", "pressure grows with depth here"], ok: 1 } },
    { id: "area", label: "Area of the big piston", kind: "fill", tex: "A=\\pi(▢)^2", opts: ["d/2", "d", "2d"], ok: "d/2", fam: "off-by-factor",
      why: { q: "Why half?", opts: ["the diameter is the radius", "you halve it for the second student", "area uses the radius, and the radius is half the diameter"], ok: 2 } },
    { id: "answer", label: "Final answer", kind: "num" }
  ] }
};
mkdirSync(BANKS);
writeFileSync(join(BANKS, "BANK_DSK.json"), JSON.stringify({ v: 20261022, problems: [welcome, num(PLAIN, 1), num("PHYS_DA2", 2)] }));
writeFileSync(join(BANKS, "formula-sheet.json"), JSON.stringify({ v: 3, groups: [{ name: "Fluids", rows: [
  { id: "PRESSURE", tex: "P=\\frac{F}{A}" }, { id: "DENSITY", tex: "\\rho=\\frac{M}{V}" }, { id: "P_DEPTH", tex: "P=P_0+\\rho g h" }] }] }));

const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_FRONT: "BANK_DSK", STEM_FRONT_TITLE: "Exam 3",
  STEM_TODAY: process.env.STEM_TODAY || "2026-10-23", STEM_TRIES: join(TMP, "tries.json") }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 900)); }
}
/* the size matrix (PLAN): the side-by-side breakpoint (720) and one px over, laptops, desktops, 125% / 150% zoom at 1366 (CSS px = window / zoom) */
const SIZES = (process.env.SIZES || "720x800,721x800,1024x768,1280x720,1366x768,1440x900,1920x1080,2560x1440,1366x768@1.25,1366x768@1.5").split(",").map(s => {
  const [wh, z] = s.split("@"), [w, h] = wh.split("x").map(Number), zoom = +(z || 1);
  return { name: s, zoom, viewport: { width: Math.round(w / zoom), height: Math.round(h / zoom) } };
});
const ENGINES = (process.env.ENGINES || "chromium").split(",");
const LONG = Array.from({ length: 14 }, (_, i) => `Step ${i + 1}: pressure is force over area, so divide the weight by the piston's area and keep the units in pascals.`).join("\n\n");

async function context(browser, size, init) {
  const ctx = await browser.newContext({ viewport: size.viewport, deviceScaleFactor: size.zoom, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><body style='margin:0;background:#222'></body>" }));
  await ctx.route(/\/explain$/, r => r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: LONG }));
  await ctx.addInitScript(init => { try {
    localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9");
    for (const [k, v] of Object.entries(init)) localStorage.setItem(k, v);
  } catch { /* blocked */ }
  window.__cls = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls.push({ v: e.value,
    nodes: (e.sources || []).map(s => s.node && s.node.nodeType === 1 ? s.node : s.node && s.node.parentElement).filter(Boolean) }); }).observe({ type: "layout-shift", buffered: true }); } catch { /* no layout-shift (firefox / webkit) */ } }, init);
  const page = await ctx.newPage(), errs = [];
  page.on("pageerror", e => errs.push(e.message));
  return { ctx, page, errs };
}
/* the start line's toast (W112) lives 4 s with a running bar: let it go before the flow, so only taps change pixels */
async function settle(page) {
  await page.evaluate(() => document.fonts && document.fonts.ready);
  const up = () => { const t = document.querySelector(".stoast"); return !!t && !!t.getClientRects().length && getComputedStyle(t).visibility !== "hidden" && getComputedStyle(t).opacity !== "0"; };
  const shown = await page.waitForFunction(up, null, { timeout: 4000 }).then(() => true, () => false);   // it may come late (WebKit): wait for it to show
  if (shown) { await page.click(".stoast-x"); await page.waitForFunction(u => !(0, eval)(u)(), up.toString(), { timeout: 9000 }); }   // closed by its X; no room = it never shows
  await page.mouse.move(1, 1);
  await page.waitForTimeout(700);   // keep: layout settle
}
const rectOf = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null;
  const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom, r: r.right }; }, sel);
/* where the question column's pieces sit (page coords) and what the ladder rows are */
const qCol = page => page.evaluate(() => {
  const o = {};
  for (const s of [".top", "#freeze", "#problem", "#blocks", "#fb", "#sash", "#work"]) { const e = document.querySelector(s); if (e && e.getClientRects().length) { const r = e.getBoundingClientRect(); o[s] = [r.x, r.y, r.width, r.height]; } }
  return o;
});
const rows = page => page.evaluate(() => [...document.querySelectorAll("#q .rp-step")].map(li => { const r = li.getBoundingClientRect(); return { id: li.dataset.id, state: li.dataset.state, x: r.x, y: r.y, w: r.width, h: r.height }; }));

/* ---- the pixel diff, in a blank page's canvas: shots are PNG buffers; boxes in CSS px (scaled by the zoom) ---- */
let differ = null;
async function diff(before, frames, allow, zoom, live) {
  return differ.evaluate(async ({ before, frames, allow, zoom, live }) => {
    const load = async b64 => { const bm = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
      const c = new OffscreenCanvas(bm.width, bm.height), x = c.getContext("2d"); x.drawImage(bm, 0, 0); return x.getImageData(0, 0, bm.width, bm.height); };
    const B = await load(before), W = B.width, H = B.height;
    const ok = new Uint8Array(W * H);
    for (const a of allow) { const x0 = Math.max(0, Math.floor((a.x - 3) * zoom)), y0 = Math.max(0, Math.floor((a.y - 3) * zoom)),
      x1 = Math.min(W, Math.ceil((a.x + a.w + 3) * zoom)), y1 = Math.min(H, Math.ceil((a.y + a.h + 3) * zoom));
      for (let y = y0; y < y1; y++) ok.fill(1, y * W + x0, y * W + x1); }
    const changed = img => { const m = new Uint8Array(W * H); if (img.width !== W || img.height !== H) return m.fill(1);
      for (let i = 0, p = 0; i < m.length; i++, p += 4) if (Math.abs(img.data[p] - B.data[p]) > 16 || Math.abs(img.data[p + 1] - B.data[p + 1]) > 16 || Math.abs(img.data[p + 2] - B.data[p + 2]) > 16) m[i] = 1;
      return m; };
    const clusters = mask => {                                               // 8-connected clusters of set pixels, > 64 px each: [{ n, x0, y0, x1, y1 }]
      const seen = new Uint8Array(W * H), out = [], st = [];
      for (let i = 0; i < mask.length; i++) {
        if (!mask[i] || seen[i]) continue;
        let n = 0, x0 = W, y0 = H, x1 = 0, y1 = 0; st.push(i); seen[i] = 1;
        while (st.length) { const j = st.pop(), x = j % W, y = (j - x) / W; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
            const k = yy * W + xx; if (mask[k] && !seen[k]) { seen[k] = 1; st.push(k); } } }
        if (n > 64) out.push({ n, x0: x0 / zoom | 0, y0: y0 / zoom | 0, x1: x1 / zoom | 0, y1: y1 / zoom | 0 });
      }
      return out;
    };
    const masks = [];
    for (const f of frames) masks.push(changed(await load(f)));
    const last = masks[masks.length - 1], res = [];
    masks.forEach((m, k) => {
      const out = new Uint8Array(W * H), back = new Uint8Array(W * H);
      for (let i = 0; i < m.length; i++) { if (m[i] && !ok[i]) out[i] = 1; if (m[i] && !last[i] && !(live && ok[i])) back[i] = 1; }
      res.push({ k, outside: clusters(out), back: k < masks.length - 1 ? clusters(back) : [] });
    });
    /* the diff PNG of the worst frame: changed pixels red (outside) / amber (allowed), the allowed boxes dim */
    let png = null;
    const worst = res.findIndex(r => r.outside.length || r.back.length);
    if (worst >= 0) {
      const c = new OffscreenCanvas(W, H), x = c.getContext("2d"), img = x.createImageData(W, H), m = masks[worst];
      for (let i = 0, p = 0; i < m.length; i++, p += 4) { const g = (B.data[p] + B.data[p + 1] + B.data[p + 2]) / 9;
        if (m[i]) { img.data[p] = 255; img.data[p + 1] = ok[i] ? 170 : 0; img.data[p + 2] = 0; } else { img.data[p] = img.data[p + 1] = img.data[p + 2] = ok[i] ? g + 30 : g; }
        img.data[p + 3] = 255; }
      x.putImageData(img, 0, 0);
      const blob = await c.convertToBlob({ type: "image/png" }), buf = new Uint8Array(await blob.arrayBuffer());
      let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      png = btoa(s);
    }
    return { res, worst, png };
  }, { before: before.toString("base64"), frames: frames.map(f => f.toString("base64")), allow, zoom, live });
}
const AT = [50, 150, 300, 600];
/* tap = the action; allowFn(after) = the boxes allowed to change (CSS px, viewport). Shoots before + AT, diffs, throws on red */
/* tap.live: the allowed boxes hold content that animates on its own (Cluck typing his reply): there a frame may differ from the last one */
async function gate(page, label, size, tap, allowFn) {
  if (tap.prep) await tap.prep();                                          // the student scrolls to it first (Playwright's click would, inside the shots)
  await page.waitForTimeout(250);   // keep: layout settle
  const before = await page.screenshot({ caret: "hide" });
  const q0 = await qCol(page), r0 = await rows(page), top0 = tap.seat ? await tap.seat() : 0;
  const focus0 = await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null;   // its focus ring leaves on a tap elsewhere: that box may change
    const r = (e.closest(".ff") || e).getBoundingClientRect(); return { x: r.x - 4, y: r.y - 4, w: r.width + 8, h: r.height + 8 }; });
  await page.evaluate(() => { window.__cls = []; });
  const t0 = Date.now(); await tap(); const frames = [], at = [];
  for (const ms of AT) { const w = ms - (Date.now() - t0);
    if (w > 0) await page.waitForTimeout(w);                                  // keep: app timer L6 needs a shot at +50/+150/+300/+600 ms after the tap
    at.push(Date.now() - t0); frames.push(await page.screenshot({ caret: "hide" })); }
  const q1 = await qCol(page), r1 = await rows(page), by = tap.seat ? await tap.seat() - top0 : 0;   // tap.seat (step page only): the scroll that seats the next step is not a move of the pieces
  const allow = [...await allowFn({ r0, r1, q0, q1 }), ...(focus0 ? [focus0] : [])];
  const { res, worst, png } = await diff(before, frames, allow, size.zoom, !!tap.live);
  const tag = `${size.engine}-${size.name.replace(/[@.]/g, "_")}-${label.replace(/\W+/g, "_")}`;
  if (DIFF_DIR) { mkdirSync(DIFF_DIR, { recursive: true }); writeFileSync(join(DIFF_DIR, tag + "-0before.png"), before);
    frames.forEach((f, k) => writeFileSync(join(DIFF_DIR, `${tag}-${AT[k]}.png`), f)); if (png) writeFileSync(join(DIFF_DIR, tag + "-DIFF.png"), Buffer.from(png, "base64")); }
  const red = res.filter(r => r.outside.length || r.back.length).map(r => `+${AT[r.k]}ms(${at[r.k]}): outside ${JSON.stringify(r.outside.slice(0, 3))} back ${JSON.stringify(r.back.slice(0, 3))}`);
  /* L4: the question column's pieces (not #work, not the ladder card itself, which is the region meant to change) */
  const moved = [];
  for (const k of [".top", "#problem", "#blocks"]) if (q0[k] && q1[k] && q0[k].some((v, i) => Math.abs(v - q1[k][i] - (i === 1 && k !== ".top" ? by : 0)) > 1)) moved.push(`${k} ${q0[k].map(Math.round)} -> ${q1[k].map(Math.round)}`);
  const grew = a => !tap.seat ? 0 : r0.reduce((n, o) => n + (o.y < a.y ? (r1.find(r => r.id === o.id)?.h ?? o.h) - o.h : 0), 0);   // step page: a solved row shows its answer in place of its question, a 2 line question gets 1 line
  for (const a of tap.end ? [] : r0) { const b = r1.find(r => r.id === a.id); if (b && a.state === b.state && (Math.abs(a.y + grew(a) - b.y - by) > 1 || Math.abs(a.h - b.h) > 1)) moved.push(`row ${a.id} y ${Math.round(a.y)} -> ${Math.round(b.y)} h ${Math.round(a.h)} -> ${Math.round(b.h)}`); }
  const cls = await page.evaluate(() => { const w = document.querySelector("#work"); return window.__cls.filter(e => !e.nodes.length || e.nodes.some(n => !w || !w.contains(n))).reduce((s, e) => s + e.v, 0); });
  assert.deepEqual({ red, moved, cls: cls > 0.01 ? cls : 0 }, { red: [], moved: [], cls: 0 }, `${tag}: jank ${JSON.stringify({ red, moved, cls }).slice(0, 600)} (diff: DIFF_DIR=<dir> keeps ${tag}-DIFF.png)`);
}
/* the rows whose state changed (before or after box) + the tapped control */
const changedRows = ({ r0, r1 }) => { const out = [], wide = r => ({ ...r, x: r.x - 24, w: r.w + 24 });   // + the ▸ that hangs left of the number
  for (const a of r0) { const b = r1.find(r => r.id === a.id); if (!b || a.state !== b.state) { out.push(wide(a)); if (b) out.push(wide(b)); } } return out; };

/* L1 / L3 / L5 on the column as it stands */
async function column(page, tag, size) {
  const m = await page.evaluate(() => {
    const wk = document.querySelector("#work"), cs = getComputedStyle(wk), r = s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, b: b.bottom, r: b.right }; };
    const main = document.querySelector("main"), fz = document.querySelector("#freeze");
    return { sh: wk.scrollHeight, ch: wk.clientHeight, ov: cs.overflowY, work: r("#work"), ask: r("#work .cl-ft .ask"), notes: r("#work .pad, #work #scratch"), privacy: r("#privacy"), ver: r("#ver"),
      toast: r(".stoast"), ih: innerHeight, docH: document.documentElement.scrollHeight,
      tall: [...document.querySelectorAll("body *")].map(e => [e, e.getBoundingClientRect().bottom + scrollY]).filter(([e, b]) => b > innerHeight + 1 && getComputedStyle(e).position !== "fixed" && !e.closest("#work .cl-bd, .stoast"))
        .sort((a, b) => b[1] - a[1]).slice(0, 4).map(([e, b]) => `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}.${String(e.className).split(" ")[0]}@${Math.round(b)}`), qBottom: Math.max(...[...document.querySelectorAll("#stage > *, main > *")].filter(e => !e.closest("#work") && !["work", "sash", "stage"].includes(e.id) && e.getClientRects().length)
        .map(e => e.getBoundingClientRect().bottom)) + scrollY + parseFloat(getComputedStyle(main).paddingBottom)
        + parseFloat(getComputedStyle(document.body).paddingBottom) };   // the question column's foot (what may make the page scroll), + peek.js's room under the page for the duck (html.ck-room)
  });
  assert.ok(!["auto", "scroll"].includes(m.ov), `${tag}: L1 the Explain column scrolls itself (overflow-y ${m.ov})`);
  assert.ok(m.sh <= m.ch + 1, `${tag}: L1 the Explain column overflows (scrollHeight ${m.sh} > clientHeight ${m.ch})`);
  assert.ok(m.docH <= Math.max(m.ih, Math.ceil(m.qBottom)) + 1, `${tag}: L1 the page scrolls though the question column fits (doc ${m.docH}, window ${m.ih}, question column ${Math.round(m.qBottom)}; lowest: ${m.tall.join(", ")})`);
  const foot = [m.privacy, m.ver].filter(Boolean);
  for (const [name, box] of [["ask field", m.ask], ["notes", m.notes]]) {
    if (!box) continue;
    assert.ok(box.y >= 0 && box.b <= m.ih, `${tag}: L3 the ${name} is cut by the window (${Math.round(box.y)}..${Math.round(box.b)} of ${m.ih})`);
    for (const f of foot) if (f.x < box.r && f.r > box.x) assert.ok(box.b <= f.y - 8 + 0.5, `${tag}: L3 the ${name} ends ${Math.round(f.y - box.b)}px above the footer (want >= 8; ${name} ${Math.round(box.y)}..${Math.round(box.b)}, footer ${Math.round(f.y)}..${Math.round(f.b)}, window ${m.ih})`);
  }
  if (m.toast) for (const f of foot) assert.ok(!(m.toast.x < f.r && m.toast.r > f.x && m.toast.y < f.b && m.toast.b > f.y), `${tag}: L5 a toast on the footer`);
  const wheel = await page.evaluate(() => [scrollY, document.querySelector("#work").scrollTop]);
  await page.mouse.move(m.work.x + 24, m.work.y + 12); await page.mouse.wheel(0, 300); await settled(page, "#work");   // scoped: the answer bar's "waiting" sweep is not part of the column
  const after = await page.evaluate(() => [scrollY, document.querySelector("#work").scrollTop]);
  assert.equal(after[1], 0, `${tag}: L1 a wheel scrolled the Explain column itself`);
  if (m.docH <= m.ih) assert.equal(after[0], wheel[0], `${tag}: L1 a wheel over the column moved the page, which fits the window`);
  await page.mouse.wheel(0, -300); await settled(page, "#work");
  return m;
}

try {
  for (const engine of ENGINES) {
    const browser = await launchBrowser(pw, { args: ["--no-sandbox"] }, engine);
    const dctx = await browser.newContext(); differ = await dctx.newPage(); await differ.goto(BASE + "/privacy.html");
    for (const sz of SIZES) {
      const size = { ...sz, engine }, tag = `${engine} ${sz.name}`;
      /* the welcome flow, every tap */
      {
        const { ctx, page, errs } = await context(browser, size, {});
        await step(`${tag}: the welcome ladder, every tap: nothing moves outside the rows it changes (L4, L6)`, async () => {
          await page.goto(BASE + "/");
          await page.waitForSelector('#q .wl .rp-chip', { timeout: 10000 });
          await settle(page);
          /* step page (v7): tiles, field and Check stand under the rail, one step at a time. A tap may change the card under the rail; when the next step
             is seated the question column scrolls, then all of that column repaints. The rail's rows may not move, nothing outside the column and the start note (it goes on the first tap) may repaint; end = the list turns into the summary with every question in it; live = the new tiles fade in (the mock's motion) */
          const STEP = !!await page.$('#q .rp[data-look="step"]'), act = sel => STEP ? `#q .wl ${sel}` : `#q .rp-step[data-state="active"] ${sel}`;
          const seen = () => page.evaluate(() => { const b = e => { const r = e.getBoundingClientRect(); return { x: r.x - 4, y: r.y - 4, w: r.width + 8, h: r.height + 8 }; }, sc = [...document.querySelectorAll("#freeze, #freezeIn")];
            const rail = document.querySelector("#q .wl .rp-steps").getBoundingClientRect(), wl = b(document.querySelector("#q section.wl")); return { top: scrollY + sc.reduce((n, e) => n + e.scrollTop, 0), col: b(document.querySelector("#freeze")), rail: b(document.querySelector("#q .wl .rp-steps")), note: [...document.querySelectorAll(".stoast")].filter(e => e.checkVisibility()).map(b), under: { ...wl, y: rail.bottom, h: wl.y + wl.h - rail.bottom } }; });
          const tapStep = async (label, tap, allow) => { if (!STEP) return gate(page, label, size, tap, allow);
            let a; await gate(page, label, size, Object.assign(async () => { a = await seen(); await tap(); }, { prep: tap.prep, live: true, end: label === "4-answer", seat: async () => (await seen()).top }), async c => { const z = await seen(); return a.top !== z.top ? [z.col, ...a.note, ...z.note] : [...changedRows(c), ...c.r1.filter(r => r.state === "active"), ...(label === "4-answer" ? [a.rail, z.rail] : []), a.under, z.under, ...a.note, ...z.note]; }); };
          /* a tap where the student sees it: scrolled into view first (prep, before the shots), then a plain mouse click at its centre (page.click
             would scroll again inside the shots on WebKit) */
          const tapIn = sel => { let at = null; return Object.assign(async () => { await page.mouse.click(at.x, at.y); }, { prep: async () => {
            const l = page.locator(act(sel)).first(); await l.scrollIntoViewIfNeeded(); await page.waitForTimeout(100); const b = await l.boundingBox(); at = { x: b.x + b.width / 2, y: b.y + b.height / 2 }; } }); };   // keep: layout settle
          const chipAllow = sel => async c => [...changedRows(c), ...(await page.$$eval(act(sel), els => els.map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })))];
          await tapStep("1-pick", tapIn('.rp-chip[data-v="a"]'), async c => changedRows(c));
          await tapStep("2-sheet", tapIn('.rp-chip[data-v="PRESSURE"]'), async c => changedRows(c));
          /* the fill step: its value, then its why, in the same row (the row stays active between: the row itself is what changes) */
          const row = id => async () => { const r = await rows(page); return r.filter(x => x.id === id); };
          /* a future step's follow-up does not leak its answer (W129 shot QA: "Why half?" showed before d/2): drawn for its room, unseen until the pick */
          const whyBox = () => page.evaluate(() => { const fz = document.querySelector("#freeze"), st = fz ? fz.scrollTop : 0; const e = document.querySelector('#q .rp-step[data-id="area"] .rp-why'); if (!e) return null; const r = e.getBoundingClientRect();
            return { vis: getComputedStyle(e).visibility, seen: !e.classList.contains("rp-mask") && [...e.querySelectorAll(".rp-q, .rp-chip")].some(c => getComputedStyle(c).visibility === "visible"), y: r.y + scrollY + st, h: r.height,   // LADDER-UI (Nov 3): before the pick a masked preview (words unseen), not an empty room; Tony Dec 2: + the QA column's scrollTop
              rows: [...document.querySelectorAll("#q .rp-step")].filter(l => l.dataset.id !== "area").map(l => l.getBoundingClientRect().y + scrollY + st) }; });
          const w0 = STEP ? null : await whyBox();
          if (STEP) assert.equal(await page.locator("#q .wl .rp-chip[data-why]").count(), 0, `${tag}: the "why" tiles show before d/2`);
          else assert.ok(w0 && !w0.seen && w0.h > 0, `${tag}: before d/2 the area step's "why" row shows or has no room: ${JSON.stringify(w0)}`);
          await tapStep("3-fill", tapIn('.rp-chip[data-v="d/2"]'), async c => [...changedRows(c), ...(await row("area")())]);
          const w1 = STEP ? null : await whyBox();
          if (STEP) assert.ok(await page.locator("#q .wl .rp-chip[data-why]").count() > 1, `${tag}: after d/2 the "why" tiles are not shown`);
          else assert.ok(w1.seen && w1.vis === "visible", `${tag}: after d/2 the "why" row is not shown: ${JSON.stringify(w1)}`);
          if (!STEP) assert.ok(Math.abs(w1.y - w0.y) <= 1 && Math.abs(w1.h - w0.h) <= 1 && w1.rows.every((y, k) => Math.abs(y - w0.rows[k]) <= 1),
            `${tag}: the "why" row's reveal moved something: ${JSON.stringify({ w0, w1 })}`);
          await tapStep("3-why", tapIn('.rp-chip[data-why="2"]'), async c => changedRows(c));
          await page.fill(act(".rp-in"), "3.74");
          /* the last Check: the answer row, the done line and Next arrive at the card's foot (below the ladder: meant to change) */
          await tapStep("4-answer", tapIn(".rp-check"), async c => { const wl = await rectOf(page, "#q section.wl"), a = c.r0.find(r => r.id === "answer");
            return [...changedRows(c), { x: wl.x, y: a.y, w: wl.w, h: wl.b - a.y + 80 }]; });
          /* flag off: the answered typed row keeps its locked field in place (welcome.css W129 "the form stays put"). Dropping it frees the card's
             foot, where the start-line toast has been waiting for room: it slides in over the next frames and L6 reads that as a repaint. */
          if (!STEP) assert.ok(await page.$('#q .rp-step[data-id="answer"] .rp-in'), `${tag}: the answered typed row dropped its locked field (flag off)`);
          assert.ok(await page.$("#q section.wl .nx"), "no Next after the welcome");
          assert.deepEqual(errs, []);
        });
        await ctx.close();
      }
      /* the Explain column with the notes, the brainrot fold, then Cluck open (a normal item: a miss, his reply, "okay, but how?") */
      {
        const { ctx, page, errs } = await context(browser, size, { "stem-welcome-BANK_DSK": "1" });
        await step(`${tag}: the Explain column (notes, the brainrot fold, Cluck open) is one window tall, never its own scroller, clear of the footer (L1-L6)`, async () => {
          await page.goto(BASE + "/#" + PLAIN);
          await page.waitForSelector("#ans", { timeout: 10000 });
          await settle(page);
          await column(page, `${tag} notes`, size);
          if (await page.$("#work .rot-link")) {
            const fold = () => page.click("#work .rot-link"); fold.live = true;   // V2: the box holds the idle opener + starters; the scroll-down fade (.below) follows the box as it grows, so its edge may repaint once
            await gate(page, "fold", size, fold, async c => [{ x: c.q0["#work"][0], y: c.q0["#work"][1], w: c.q0["#work"][2], h: Math.max(c.q0["#work"][3], c.q1["#work"][3]) }]);
            await column(page, `${tag} folded`, size);
            await page.click("#work .rot-link"); await settled(page, "#work");
          }
          await page.fill("#ans", "1"); await page.keyboard.press("Enter");
          /* BIG PLAN V1 (Tony Nov 2): Cluck's box is open from load on desktop sugar, so a miss streams into it and nothing opens or moves */
          await page.waitForSelector("#work.cl-on .cl-ft .ask", { timeout: 5000 });
          await settled(page, "#work");   // the answer bar's 10 s "waiting" sweep sits outside #work
          await column(page, `${tag} cluck`, size);
          const bd = await rectOf(page, "#work .cl-bd");                     // L2: his log scrolls inside itself
          const sc = await page.$eval("#work .cl-bd", e => [e.scrollHeight, e.clientHeight]);
          if (sc[0] > sc[1] + 4) {
            await page.waitForTimeout(1600);                                   // keep: browser wheel-latch settle (Gecko/WebKit ~1.5 s), not app state
            await page.mouse.move(bd.x + 24, bd.y + Math.min(16, bd.h / 4)); await page.mouse.wheel(0, 200); await settled(page, "#work .cl-bd");   // its top: the scroll-down disc + fade lie over its foot
            /* Chromium (CI): a real wheel. Firefox / WebKit latch a wheel run to the page while his reply is still typing (the log grows under it):
               there the log must at least be a live scroller (overflow auto, scrollTop takes) */
            const moved = engine === "chromium" ? await page.waitForFunction(() => document.querySelector("#work .cl-bd").scrollTop > 0, null, { timeout: 2000 }).then(() => true, () => false)
              : await page.$eval("#work .cl-bd", e => { if (e.scrollTop > 0) return true; e.scrollTop = 30; return e.scrollTop > 0 && getComputedStyle(e).overflowY === "auto"; });
            assert.ok(moved, `${tag}: L2 Cluck's log does not scroll (log ${Math.round(bd.y)}+${Math.round(bd.h)}, ${sc[0]}/${sc[1]}; under the pointer: ${await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + "." + e.className : "none"; }, [bd.x + 24, bd.y + Math.min(16, bd.h / 4)])}, page ${await page.evaluate(() => scrollY)})`);
          }
          assert.deepEqual(errs, []);
        });
        await ctx.close();
      }
    }
    /* todo 135 (Tony, Oct 29: "add 3 more brainrot vid for desktop"): docked, 6 categories (one video each) in the same box, one row
       that scrolls sideways, same 9:16 frames and height cap, so the column is as tall as with 3; 4-6 lazy. The corner keeps 2; a phone gets none */
    {
      const { ctx, page, errs } = await context(browser, { viewport: { width: 1440, height: 900 }, zoom: 1 }, { "stem-welcome-BANK_DSK": "1" });
      const asked = []; await ctx.route(/youtube-nocookie\.com\/embed\//, r => { asked.push(new URL(r.request().url()).pathname.split("/").pop()); return r.fallback(); });
      await step(`${engine} 1440x900: docked brainrot shows 6 videos from 6 categories, one sideways-scrolling row, the column as tall as with 3 (todo 135)`, async () => {
        await page.goto(BASE + "/#" + PLAIN);
        await page.waitForSelector("#work .rot.docked .vid", { timeout: 10000 });
        await settle(page);
        const m = () => page.evaluate(() => {
          const d = document.querySelector("#rot .duo"), v = [...d.querySelectorAll(".vid")].map(x => x.getBoundingClientRect()), w = document.querySelector("#work").getBoundingClientRect();
          return { srcs: [...d.querySelectorAll("iframe")].map(f => f.src || f.dataset.src), lazy: [...d.querySelectorAll("iframe")].map(f => f.getAttribute("loading")), cats: window.stemBrainrot.cats.map(([, l]) => l.map(([id]) => id)),
            row: v.every(r => Math.abs(r.top - v[0].top) < 1 && Math.abs(r.height - v[0].height) < 1 && Math.abs(r.width - v[0].width) < 1), tall: v.every(r => Math.abs(r.height / r.width - 16 / 9) < 0.02),
            cap: v.every(r => r.height <= innerHeight * 0.4 + 1), side: d.scrollWidth > d.clientWidth + 1 && getComputedStyle(d).overflowX === "auto",
            duo: Math.round(d.getBoundingClientRect().height), rot: Math.round(document.querySelector("#rot").getBoundingClientRect().height), work: [Math.round(w.top), Math.round(w.height)],
            notes: Math.round(document.querySelector("#scratch").getBoundingClientRect().height),
            pad: [v[0].left - d.getBoundingClientRect().left - d.clientLeft, parseFloat(getComputedStyle(d).paddingLeft)] };
        });
        const six = await m(), before = asked.slice();
        assert.equal(six.srcs.length, 5, `5 players docked: ${six.srcs.length}`);
        const catOf = s => six.cats.findIndex(ids => ids.some(id => s.includes("/embed/" + id + "?")));
        assert.equal(new Set(six.srcs.map(catOf).filter(k => k >= 0)).size, 5, `5 different categories: ${six.srcs.map(catOf)}`);
        assert.equal(new Set(six.srcs.map(s => new URL(s).pathname)).size, 5, "no video twice");
        assert.deepEqual([six.row, six.tall, six.cap, six.side], [true, true, true, true], `one row of same-size 9:16 frames, <= 40vh, scrolling sideways: ${JSON.stringify(six)}`);
        assert.deepEqual(six.lazy.slice(3), ["lazy", "lazy"], "videos 4-5 load lazily");
        assert.ok(six.srcs.slice(4).every(s => !before.some(id => s.includes("/embed/" + id + "?"))), `videos 4-6 loaded before the row was scrolled: asked ${before}; ${await page.$eval("#rot .duo", d => JSON.stringify([d.getBoundingClientRect().toJSON(), [...d.children].map(v => Math.round(v.getBoundingClientRect().left) + "+" + Math.round(v.getBoundingClientRect().width))]))}`);
        await page.$eval("#rot .duo", d => d.scrollTo({ left: d.scrollWidth, behavior: "instant" }));
        await page.waitForFunction(() => { const d = document.querySelector("#rot .duo"); return !!d && [...d.querySelectorAll("iframe")].filter(f => f.getAttribute("src")).length >= 5; }, null, { timeout: 5000 });
        await settled(page, "#rot .duo");
        assert.equal(new Set(asked).size, 5, `scrolled to the end, all 5 load: ${asked}`);
        await page.$eval("#rot .duo", d => d.scrollTo({ left: 0, behavior: "instant" })); await settled(page, "#rot .duo");
        { const p = (await m()).pad; assert.ok(Math.abs(p[0] - p[1]) < 0.5, `scrolled back, the first video sits in the box's padding (a snap ate it): ${p}`); }
        if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, "brainrot-6-1440.png") });
        /* the same page with 3: drop 4-6 and measure again (the box's height is one row, so nothing moves) */
        await page.$$eval("#rot .vid", vs => vs.slice(3).forEach(v => v.remove())); await settled(page, "#work");
        const three = await m();
        assert.deepEqual([six.duo, six.rot, six.work, six.notes], [three.duo, three.rot, three.work, three.notes], "the column with 6 vs with 3 (box, rot, #work top + height, notes)");
        assert.deepEqual(errs, []);
      });
      await ctx.close();
    }
    {
      const { ctx, page } = await context(browser, { viewport: { width: 710, height: 900 }, zoom: 1 }, { "stem-welcome-BANK_DSK": "1" });
      /* ICK5-NOROT (Tony Nov 18): under 900px there is no brainrot, so the 710 floating corner is retired */
      await step(`${engine} 710x900 (not side by side, not a phone): no brainrot under 900px (ICK5-NOROT: no box, no player)`, async () => {
        await page.goto(BASE + "/#" + PLAIN);
        await page.waitForSelector("#ans", { timeout: 10000 }); await settled(page, "#rot");
        assert.deepEqual(await page.evaluate(() => [!!document.querySelector("#rot:not([hidden])"), document.querySelectorAll("iframe").length]), [false, 0]);
      });
      await ctx.close();
    }
    {
      const { ctx, page } = await context(browser, { viewport: { width: 390, height: 844 }, zoom: 1 }, { "stem-welcome-BANK_DSK": "1" });
      await step(`${engine} 390x844: a phone still gets no brainrot (no box, no player: Tony, Oct 17)`, async () => {
        await page.goto(BASE + "/#" + PLAIN);
        await page.waitForSelector("#ans", { timeout: 10000 }); await settled(page, "#rot");
        assert.deepEqual(await page.evaluate(() => [!!document.querySelector("#rot:not([hidden])"), document.querySelectorAll("iframe").length]), [false, 0]);
      });
      await ctx.close();
    }
    await browser.close();
  }
} finally {
  srv.kill();
}
console.log(failures ? `\n${failures} failing` : "\nall ok");
process.exit(failures ? 1 : 0);
