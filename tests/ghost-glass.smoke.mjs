// GHOST-HYBRID-FROST smoke (Tony Nov 23): ONE frost look on the v7 question card — variant 3, the glass lens (a static displacement lens + frost).
// Loads it at 390 and 1280, hides the text, and screenshots the card twice: ghost SHOWN vs ghost HIDDEN. The rendered ghost's max luminance gain over
// the card background must stay between 0.15x and 0.40x the value measured on origin/main (3420956, 2026-11-30; MAIN_GAIN below), so a vanished ghost
// fails the floor and a raised body fails the ceiling. The contrast check is a readability GUARD only: it samples the same single visible copy
// (nth-child(2)) as before, not new stacked coverage. Also checks the sheet covers the WHOLE card,
// one backdrop-filtered layer, the static lens, the numeral paint alpha floor AND ceiling .30, reduced transparency / fx-dim-a11y cut the ghost box
// (display:none), ?gv= is ignored (the variants are gone), and flag off leaves no glass.
// Own serve.py, uploaded bank.   node tests/ghost-glass.smoke.mjs [port]
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./pw-browser.mjs";
import { serverUp } from "./lib/boot.mjs";
import { settled } from "./lib/wait.mjs";
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), PORT = +(process.argv[2] || 8851), BASE = `http://127.0.0.1:${PORT}`;
const TRIES = join(mkdtempSync(join(tmpdir(), "ghostglass-")), "tries.json");
const Q = "A 0.45 kg stone is thrown horizontally at 12 m/s from the edge of a 38 m cliff above a calm lake. Treat the air as still for the first part, then switch on a linear drag force of magnitude b v with b = 0.08 kg/s, and keep the lake surface as the zero of height. The stone leaves the hand 1.6 m above the cliff edge. How far from the base of the cliff does the stone land, and by how much does the drag shorten that range compared with the drag-free flight?";
const FILE = { v: 20261022, problems: [{ code: "PSY_G12", type: "num", answer: "42", tol: 0.01, wish: true, how: "Number only.", body: [{ type: "text", md: Q }] }] };
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_TRIES: TRIES, STEM_TODAY: "2026-10-23" }, stdio: "ignore" });
await serverUp(BASE);
const browser = await launchBrowser(pw);
let fails = 0;
async function fresh(ui, vp, q, ua, init) {
  const phone = vp.width < 500, ctx = await browser.newContext({ viewport: vp, hasTouch: phone, isMobile: phone, serviceWorkers: "block", deviceScaleFactor: 1, ...(ua ? { userAgent: ua } : {}) });
  if (ua) await ctx.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, "userAgentData", { get: () => undefined, configurable: true }); } catch (e) {} });
  if (init) await ctx.addInitScript(init);
  await ctx.addCookies([{ name: "stem-mode-v", value: "2", url: BASE }]);
  const page = await ctx.newPage(); await page.goto(`${BASE}/${ui ? "?ui=v7" + (q || "") : "?ui=off"}`);
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("#upload")]);
  await fc.setFiles({ name: "gg.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(FILE)) });
  await page.waitForFunction(() => (document.querySelector("#pcode")?.textContent || "") === "PSY_G12" && !document.querySelector("#freeze").hidden
    && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), null, { timeout: 8000 });
  await settled(page); await page.waitForTimeout(400);
  await page.waitForFunction(() => !document.querySelector(".qghostbox.qanim") || document.getAnimations().every(a => a.playState === "finished"), null, { timeout: 5000 });   // no half-run echo frame is ever measured
  return { ctx, page };
}
async function measure(vp) {
  const { ctx, page } = await fresh(true, vp);
  const info = await page.evaluate(() => {
    const p = document.getElementById("problem"), num = p.querySelector(".qghost i:nth-child(2)"), pr = p.getBoundingClientRect();
    const st = getComputedStyle(num), nr = num.getBoundingClientRect(), rows = [];
    const qf = p.querySelector(":scope > .qfrost"), lens = document.getElementById("qg-lens");
    const qr = qf && qf.getBoundingClientRect(), qs = qf && getComputedStyle(qf), ps = getComputedStyle(p);
    p.querySelectorAll(".qhead, .qsetup, .qlead").forEach(e => { const rg = document.createRange(); rg.selectNodeContents(e);
      for (const q of rg.getClientRects()) if (q.width > 2 && q.right > nr.left && q.left < nr.right && q.bottom > nr.top && q.top < nr.bottom) rows.push({ x: q.left - pr.left, y: q.top - pr.top, w: q.width, h: q.height, ink: getComputedStyle(e).color }); });
    const blur = lens && lens.querySelector("feGaussianBlur") ? lens.querySelector("feGaussianBlur").getAttribute("stdDeviation") : "";
    // the rendered glyph rect (the one visible front copy), clipped to the card: qbr bleeds the numeral off the bottom-right corner
    const gx = Math.max(nr.left, pr.left), gy = Math.max(nr.top, pr.top), gX = Math.min(nr.right, pr.right), gY = Math.min(nr.bottom, pr.bottom);
    return { filter: st.filter, scrim: !!p.querySelector(":scope > .qscrim i"), rows, gvAttr: document.documentElement.hasAttribute("data-gv"),
      frost: !!qf, frostFilter: qf ? qs.backdropFilter : "",
      box: { x: qr && qr.left - pr.left, y: qr && qr.top - pr.top, w: qr && qr.width, h: qr && qr.height,
        radius: qs && qs.borderTopLeftRadius, cardRadius: ps.borderTopLeftRadius, cardW: pr.width, cardH: pr.height },
      lens: !!lens, lensOn: document.documentElement.dataset.qfLens === "1", blur: blur ? parseFloat(blur) * pr.width : -1,
      paint: (st.backgroundImage.match(/rgba?\([^)]*?,\s*([\d.]+)\)/g) || []).map(s => parseFloat(s.match(/,\s*([\d.]+)\)/)[1])).reduce((a, b) => Math.max(a, b), 0),
      layers: [...p.querySelectorAll("*")].filter(e => { const f = getComputedStyle(e).backdropFilter; return f && f !== "none"; }).length,
      anim: qf ? getComputedStyle(qf).animationName : "none",
      glyph: { x: gx - pr.left, y: gy - pr.top, w: Math.max(0, gX - gx), h: Math.max(0, gY - gy) } };
  });
  assert.equal(info.gvAttr, false, "no html[data-gv]: the ?gv variants are gone");
  assert.equal(info.layers, 1, "phone-safe: exactly ONE backdrop-filtered layer under #problem, got " + info.layers);
  assert.equal(info.anim, "none", "the frost never animates");
  assert.ok(info.filter.includes("qg-glass"), "numeral has the glass filter: " + info.filter);
  assert.ok(!info.scrim, "SWISS-GLYPH: no scrim pills behind the words (the glyph itself is dimmer): " + JSON.stringify(info.scrim));
  assert.ok(info.frost, "the frost sheet exists");
  assert.ok(info.frostFilter.includes("qg-lens"), "the frost uses the static lens #qg-lens: " + info.frostFilter);
  assert.ok(info.lens && info.lensOn, "the static lens filter #qg-lens is built");
  assert.ok(Math.abs(info.box.x) < 1 && Math.abs(info.box.y) < 1 && Math.abs(info.box.w - info.box.cardW) < 1 && Math.abs(info.box.h - info.box.cardH) < 1,
    `the sheet is the WHOLE card (inset 0): sheet ${info.box.w.toFixed(1)}x${info.box.h.toFixed(1)} at ${info.box.x.toFixed(1)},${info.box.y.toFixed(1)} vs card ${info.box.cardW.toFixed(1)}x${info.box.cardH.toFixed(1)}`);
  assert.equal(info.box.radius, info.box.cardRadius, "the sheet inherits the card's radius");
  assert.ok(info.blur > 0 && info.blur <= 4, "the lens frost is <= 4px on the numeral (" + info.blur.toFixed(2) + "px)");
  // Tony locked the numeral body at .30 (22f8349: ghost .30 / .20); it was .42 before. Floor + ceiling: raising the body alpha cannot undo the box dim.
  assert.ok(info.paint >= 0.30, "the numeral body alpha floor .30 (" + info.paint + ")");
  assert.ok(info.paint <= 0.30, "the numeral body alpha ceiling .30 (locked; raising it cannot undo the dim): " + info.paint);
  assert.ok(info.rows.length, "some text line crosses the front copy");
  await page.addStyleTag({ content: "#problem .blocks, #problem .blocks * { color: transparent !important; text-shadow: none !important; -webkit-text-stroke: 0 !important; } #problem > button { visibility: hidden !important; }" });
  await page.waitForTimeout(150);
  const box = await page.evaluate(() => { const r = document.getElementById("problem").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const shown = await page.screenshot({ clip: { x: box.x, y: box.y, width: box.w, height: box.h } });
  await page.evaluate(() => { const g = document.querySelector("#problem > .qghostbox"); if (g) g.style.visibility = "hidden"; });
  const hidden = await page.screenshot({ clip: { x: box.x, y: box.y, width: box.w, height: box.h } });
  const px = await page.evaluate(async ({ shownB64, hiddenB64, rows, glyph }) => {
    const load = async b64 => { const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0); return { c, x }; };
    const { c, x } = await load(shownB64), h = await load(hiddenB64);
    const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, L = k => .2126 * f(k[0]) + .7152 * f(k[1]) + .0722 * f(k[2]);
    let worst = 99, inkWorst = null;
    for (const r of rows) {
      const d = x.getImageData(Math.max(0, r.x | 0), Math.max(0, r.y | 0), Math.max(1, Math.min(r.w | 0, c.width - (r.x | 0))), Math.max(1, r.h | 0)).data, m = r.ink.match(/\d+/g).map(Number), lt = L(m);
      let maxL = 0; for (let i = 0; i < d.length; i += 4) maxL = Math.max(maxL, L([d[i], d[i + 1], d[i + 2]]));
      const ratio = (lt + .05) / (maxL + .05); if (ratio < worst) { worst = ratio; inkWorst = r.ink; }
    }
    // rendered dim: the biggest luminance the ghost adds over the card background inside its own rect (both shots have the text hidden)
    let gain = 0;
    const gx = Math.max(0, glyph.x | 0), gy = Math.max(0, glyph.y | 0);
    const gw = Math.max(1, Math.min(glyph.w | 0, c.width - gx)), gh = Math.max(1, Math.min(glyph.h | 0, c.height - gy));
    if (glyph.w > 0 && glyph.h > 0) {
      const ds = x.getImageData(gx, gy, gw, gh).data, dh = h.x.getImageData(gx, gy, gw, gh).data;
      for (let i = 0; i < ds.length; i += 4) { const d = L([ds[i], ds[i + 1], ds[i + 2]]) - L([dh[i], dh[i + 1], dh[i + 2]]); if (d > gain) gain = d; }
    }
    return { worst, inkWorst, rows: rows.length, gain };
  }, { shownB64: shown.toString("base64"), hiddenB64: hidden.toString("base64"), rows: info.rows, glyph: info.glyph });
  await ctx.close(); return px;
}
async function step(name, fn) { try { const v = await fn(); console.log("ok  ", name, v ?? ""); } catch (e) { fails++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 700)); } }
// RENDERED-DIM proof: the value below was measured on origin/main (3420956) on 2026-11-30 with this exact shown-vs-hidden pair.
// Floor 0.15x: a ghost that vanishes (opacity 0) fails. Ceiling 0.40x: the owner's "x0.4" (the rendered gain is ~0.29x through the glass/frost).
const MAIN_GAIN = { 390: 0.02650, 1280: 0.02494 };   // origin/main 3420956, measured 2026-11-30
for (const w of [390, 1280]) await step(`ghost at ${w} (0.15x <= rendered gain <= 0.40x main; front-copy contrast guard >= 4.5)`, async () => {
  const r = await measure({ width: w, height: w < 500 ? 844 : 800 });
  console.log(`     ${w}px: rendered gain ${r.gain.toFixed(5)} (main ${MAIN_GAIN[w]}, limits ${(0.15 * MAIN_GAIN[w]).toFixed(5)}..${(0.40 * MAIN_GAIN[w]).toFixed(5)}); contrast guard ${r.worst.toFixed(2)}:1 over ${r.rows} front-copy lines (ink ${r.inkWorst})`);
  assert.ok(r.gain >= 0.15 * MAIN_GAIN[w], `rendered gain ${r.gain.toFixed(5)} < 0.15 x main ${MAIN_GAIN[w]} (${(0.15 * MAIN_GAIN[w]).toFixed(5)})`);
  assert.ok(r.gain <= 0.40 * MAIN_GAIN[w], `rendered gain ${r.gain.toFixed(5)} > 0.40 x main ${MAIN_GAIN[w]} (${(0.40 * MAIN_GAIN[w]).toFixed(5)})`);
  assert.ok(r.worst >= 4.5, `contrast ${r.worst.toFixed(2)} < 4.5`);
});
const cut = page => page.evaluate(() => { const b = document.querySelector("#problem > .qghostbox"), r = b && b.getBoundingClientRect(); return { display: b ? getComputedStyle(b).display : null, w: r ? r.width : 0, h: r ? r.height : 0, area: r ? r.width * r.height : 0 }; });
await step("reduced transparency (media): the ghost box is CUT, not a dim copy", async () => {
  const { ctx, page } = await fresh(true, { width: 390, height: 844 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  const r = await cut(page);
  assert.equal(r.display, "none", "prefers-reduced-transparency must display:none the ghost box: " + JSON.stringify(r));
  assert.equal(r.area, 0, "no ghost glyph box is painted: " + JSON.stringify(r));
  await ctx.close();
});
await step("fx-dim-a11y: the ghost box is CUT, not a dim copy", async () => {
  const { ctx, page } = await fresh(true, { width: 390, height: 844 });
  await page.evaluate(() => document.documentElement.classList.add("fx-dim-a11y"));
  const r = await cut(page);
  assert.equal(r.display, "none", "html.fx-dim-a11y must display:none the ghost box: " + JSON.stringify(r));
  assert.equal(r.area, 0, "no ghost glyph box is painted: " + JSON.stringify(r));
  await ctx.close();
});
await step("non-.qbr ?qcecho=tl: the cut still applies", async () => {
  const { ctx, page } = await fresh(true, { width: 390, height: 844 }, "&qcecho=tl");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  const r = await page.evaluate(() => { const p = document.getElementById("problem"), b = p.querySelector(":scope > .qghostbox"), q = b && b.getBoundingClientRect(); return { qbr: p.classList.contains("qbr"), display: b ? getComputedStyle(b).display : null, area: q ? q.width * q.height : 0 }; });
  assert.equal(r.qbr, false, "test setup: ?qcecho=tl is non-.qbr: " + JSON.stringify(r));
  assert.equal(r.display, "none", "prefers-reduced-transparency cuts the non-.qbr ghost box too: " + JSON.stringify(r));
  assert.equal(r.area, 0, "no ghost glyph box is painted: " + JSON.stringify(r));
  await ctx.close();
});
await step("?gv= is ignored (one look only)", async () => {
  const { ctx, page } = await fresh(true, { width: 390, height: 844 }, "&gv=4");
  const r = await page.evaluate(() => ({ gv: document.documentElement.hasAttribute("data-gv"), frost: !!document.querySelector("#problem > .qfrost"),
    layers: [...document.querySelectorAll("#problem *")].filter(e => { const f = getComputedStyle(e).backdropFilter; return f && f !== "none"; }).length }));
  assert.equal(r.gv, false, "?gv=4 must not set html[data-gv]"); assert.ok(r.frost, "the one sheet still renders"); assert.equal(r.layers, 1, "still one filtered layer");
  await ctx.close();
});
await step("engine guard: Firefox UA gets the plain 3px frost, no lens (SVG backdrop-filter is Blink-only)", async () => {
  const FF = "Mozilla/5.0 (Android 14; Mobile; rv:132.0) Gecko/132.0 Firefox/132.0";
  const { ctx, page } = await fresh(true, { width: 390, height: 844 }, "", FF);
  const r = await page.evaluate(() => { const q = document.querySelector("#problem > .qfrost");
    return { uad: navigator.userAgentData, ua: navigator.userAgent, attr: document.documentElement.hasAttribute("data-qf-lens"), lens: !!document.getElementById("qg-lens"), frost: !!q, bf: q ? getComputedStyle(q).backdropFilter : "" }; });
  assert.ok(/Firefox\//.test(r.ua) && r.uad === undefined, "test setup: Firefox UA, no userAgentData");
  assert.ok(r.frost, "the frost sheet still renders"); assert.equal(r.attr, false, "data-qf-lens is absent"); assert.equal(r.lens, false, "no #qg-lens filter");
  assert.equal(r.bf, "blur(3px)", "plain 3px frost: " + r.bf); await ctx.close();
});
await step("option B: perf dims keep the real frost; reduced transparency / Save-Data drop the frost and CUT the ghost", async () => {
  const FF = "Mozilla/5.0 (Android 14; Mobile; rv:132.0) Gecko/132.0 Firefox/132.0";
  const read = page => page.evaluate(() => { const q = document.querySelector("#problem > .qfrost"), g = document.querySelector("#problem .qghostbox"), c = document.documentElement.classList, gr = g.getBoundingClientRect();
    return { dim: c.contains("fx-dim"), a11y: c.contains("fx-dim-a11y"), bf: q ? getComputedStyle(q).backdropFilter : null, gf: getComputedStyle(g).filter, gd: getComputedStyle(g).display, ga: gr.width * gr.height, why: window.stemFx.why }; });
  { const { ctx, page } = await fresh(true, { width: 390, height: 844 });   // slow probe: dim for perf, frost stays
    await page.evaluate(() => { document.documentElement.classList.add("fx-dim"); });
    const r = await read(page); assert.ok(r.dim && !r.a11y && r.bf !== "none" && r.gf === "none", "perf dim keeps the frost: " + JSON.stringify(r)); await ctx.close(); }
  { const { ctx, page } = await fresh(true, { width: 390, height: 844 }, "", FF);   // Firefox Android: never a11y, frost on
    const r = await read(page); assert.ok(!r.a11y && r.bf !== "none", "FF Android keeps the frost: " + JSON.stringify(r)); await ctx.close(); }
  for (const [name, init] of [["reduced transparency", `Object.defineProperty(window, "matchMedia", { value: q => ({ matches: /reduced-transparency/.test(q), addEventListener() {}, removeEventListener() {} }) });`],
    ["Save-Data", `Object.defineProperty(Navigator.prototype, "connection", { get: () => ({ saveData: true }), configurable: true });`]]) {
    const vp = { width: 390, height: 844 }, ctx = await browser.newContext({ viewport: vp, hasTouch: true, isMobile: true, serviceWorkers: "block", deviceScaleFactor: 1 });
    await ctx.addInitScript(init); await ctx.addCookies([{ name: "stem-mode-v", value: "2", url: BASE }]);
    const page = await ctx.newPage(); await page.goto(`${BASE}/?ui=v7`);
    const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("#upload")]);
    await fc.setFiles({ name: "gg.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(FILE)) });
    await page.waitForFunction(() => (document.querySelector("#pcode")?.textContent || "") === "PSY_G12", null, { timeout: 8000 }); await page.waitForTimeout(500);
    const r = await read(page); assert.ok(r.a11y && r.dim && (r.bf === "none" || r.bf == null) && r.gd === "none" && r.ga === 0, name + " cuts the ghost: " + JSON.stringify(r)); await ctx.close();
  }
});
await step("flag off: no glass", async () => {
  const { ctx, page } = await fresh(false, { width: 390, height: 844 });
  assert.equal(await page.evaluate(() => !!document.querySelector(".qscrim, .qfrost, #qg-glass, #qg-lens, [data-gv]")), false); await ctx.close();
});
await browser.close(); srv.kill();
console.log(fails ? `${fails} FAILED` : "ghost-glass smoke: all ok"); process.exit(fails ? 1 : 0);
