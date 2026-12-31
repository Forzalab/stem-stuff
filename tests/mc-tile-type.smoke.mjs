// MC tile type smoke (Tony Nov 27, phone shot): every single-choice tile answer wears the BODY weight (regular; #762 carried the old short-text bold into the flow tile) and the letter A/B/C sits on the same BASELINE as the first line of its answer (1-line and wrapped; 360 / 390 / 1280). MCX-1: two looks by the bank's question-level `choice_style` (SCHEMA.md): TEXT (default, MCX-2) = a bento grid of equal tiles, the letter in its own column on the first baseline one Major Third step below the words (--ans-letter-* = --fs--1, 12.8/16; the words stay at body step 0, 16/24) in dimmer ink (#64729a); MATH = the bento, content CENTRED, the same letter top-left.  node tests/mc-tile-type.smoke.mjs [port]   (SHOTS=<dir> saves a shot per case)
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./pw-browser.mjs";
import { serverUp } from "./lib/boot.mjs";

const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8848), BASE = `http://127.0.0.1:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "mcal-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
copyFileSync(join(ROOT, "tests", "fixtures", "BANK_MCAL.json"), join(BANKS, "BANK_MCAL.json"));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json") }, stdio: "ignore" });
await serverUp(BASE);
let fails = 0;
async function step(name, fn) { const t = Date.now(); try { await fn(); console.log("ok  ", name, `[${((Date.now() - t) / 1e3).toFixed(1)}s]`); } catch (e) { fails++; console.log("FAIL", name, `[${((Date.now() - t) / 1e3).toFixed(1)}s]`, "\n     ", String(e.message).slice(0, 700)); } }
/* IN-PAGE INK SCAN: the tile's RGBA buffer never leaves the page. Shipping it as a JS array (Array.from(getImageData().data)) cost ~2.5 s a tile
   over CDP (a 2-3 MB array per tile), so a text item took 17-27 s: 23 steps blew the smokes lane's 240 s budget (tests/smokes.pw.mjs:17) and the
   browser was killed mid-run. Same maths as before; returns the letter's ink span (L) and the first line's (Tc = down to the first baseline,
   Tf = the whole first-line box), in CSS px. */
const scan = (p, b64, g) => p.evaluate(async ({ b64, g }) => { const im = new Image(); im.src = "data:image/png;base64," + b64; await im.decode();
  const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data, S = c.width / g.w, bg = [d[0], d[1], d[2]];
  const on = i => Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 90;
  const span = (x0, x1, y0, y1) => { let a = 1e9, z = -1; for (let y = Math.max(0, Math.floor(y0 * S)); y < Math.min(c.height, Math.ceil(y1 * S)); y++) for (let X = Math.floor(x0 * S); X < Math.min(c.width, Math.ceil(x1 * S)); X++) if (on((y * c.width + X) * 4)) { a = Math.min(a, y); z = Math.max(z, y + 1); } return z < 0 ? null : [a / S, z / S]; };
  return { L: span(g.bx0, g.bx1, g.by0, g.by1), Tc: span(g.tx0, g.tx1, g.ty0, g.bl + 0.5), Tf: g.ty1 == null ? null : span(g.tx0, g.tx1, g.ty0, g.ty1) }; }, { b64, g });
/* the REAL items: the geometry + ink of every tile (tests/lib/mc-ink.mjs measureTiles, with the pixel scan above so nothing big crosses CDP) */
async function measure(p) {
  const ls = await p.evaluate(() => [...document.querySelectorAll("#q .choices:not(.all) .opt")].map(o => o.dataset.l)), rows = [];
  for (const l of ls) {
    await p.evaluate(l => document.querySelector(`#q .opt[data-l="${l}"]`).scrollIntoView({ block: "center" }), l);
    const g = await p.evaluate(l => {
      const o = document.querySelector(`#q .opt[data-l="${l}"]`), t = o.querySelector(".txt"), b = o.querySelector(".badge"), tb = t.querySelector("p") || t, cs = getComputedStyle(t), lh = parseFloat(cs.lineHeight);
      const probe = el => { const s = document.createElement("span"); s.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline"; el.insertBefore(s, el.firstChild); const y = s.getBoundingClientRect().bottom; s.remove(); return y; };
      const R = o.getBoundingClientRect(), T = t.getBoundingClientRect(), B = b.getBoundingClientRect(), bl = probe(tb), lbl = probe(b);
      const first = (tb.firstElementChild && tb.firstElementChild.matches(".katex, code") ? tb.firstElementChild : null) || [...tb.querySelectorAll(".katex, code")].find(e => e.getBoundingClientRect().top < T.top + lh) || null;
      const kind = first ? (first.matches("code") ? "code" : "math") : "text";
      return { x: R.x, y: R.y, w: R.width, h: R.height, bl: bl - R.y, baseDy: lbl - bl, tx0: T.left - R.x, tx1: T.right - R.x, ty0: T.top - R.y, ty1: T.top - R.y + (T.height < lh * 1.5 || (t.querySelector(".mfrac") && T.height < lh * 2.2) ? T.height : lh), bx0: B.left - R.x, bx1: B.right - R.x, by0: B.top - R.y, by1: B.bottom - R.y,
        fw: cs.fontWeight, fs: cs.fontSize, lfs: getComputedStyle(b).fontSize, lines: Math.round(T.height / lh), kind };
    }, l);
    // exponents / subscripts are hidden for the scan: the eye centres the letter on the MAIN line, not on a raised 4
    await p.addStyleTag({ content: "#q .opt .msupsub { visibility: hidden !important }" }).then(h => h.evaluate(e => { e.id = "mc-ink-style"; }));
    const b64 = (await p.screenshot({ clip: { x: g.x, y: g.y, width: g.w, height: g.h } })).toString("base64");
    await p.evaluate(() => document.getElementById("mc-ink-style")?.remove());
    const { L, Tc, Tf } = await scan(p, b64, g), mid = r => (r[0] + r[1]) / 2;
    rows.push({ l, kind: g.kind, fw: g.fw, fs: g.fs, lfs: g.lfs, lines: g.lines, baseDy: +g.baseDy.toFixed(2),
      capDy: L && Tc ? +(mid(L) - mid(Tc)).toFixed(2) : null, fullDy: L && Tf ? +(mid(L) - mid(Tf)).toFixed(2) : null });
  }
  return rows;
}
const browser = await launchBrowser(pw);
async function open(code, w, h) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, serviceWorkers: "block" });
  await c.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off");
    for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-ui", "v7"); } catch { /* */ } });
  const p = await c.newPage();
  await p.goto(BASE + "/#BANK_MCAL");
  await p.waitForFunction(() => /^CALC1_/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 10000 });
  await p.evaluate(h => { location.hash = h; }, code);
  await p.waitForFunction(h => document.querySelector("#pcode")?.textContent === h, code, { timeout: 8000 });
  await p.waitForSelector("#qnav:not([hidden])", { timeout: 10000 });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction(() => !!document.querySelector("#q .choices")?.dataset.bento, null, { timeout: 5000 });
  await p.waitForFunction(() => !document.querySelector("#splash"), null, { timeout: 15000 });
  await p.waitForTimeout(600);
  await p.evaluate(() => { for (const e of document.querySelectorAll("body *")) if (e.children.length === 0 && /Ready when you are/.test(e.textContent)) { let b = e; while (b && getComputedStyle(b).position !== "fixed") b = b.parentElement; if (b) b.style.visibility = "hidden"; } });   // the rewards banner floats over a tile
  return p;
}
for (const [w, h] of [[360, 780], [390, 844], [1280, 800]])
  for (const [code, what] of [["CALC1_AL3", "plain text, 7 options (one wraps)"], ["CALC1_AL4", "mixed text + math"], ["CALC1_AL5", "long text (wrapped tiles)"]])
    await step(`${w}x${h} ${what}: weight == body, letter ink centre == first-line ink centre (<= 1px)`, async () => {
      const p = await open(code, w, h);
      const res = await p.evaluate(() => {
        // MCX-1 geometry: the style, the letter's offset in its tile, and how far the words' middle is from the tile's middle (x)
        const corner = o => { const R = o.getBoundingClientRect(), B = o.querySelector(".badge").getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(o.querySelector(".txt"));
          const oc = getComputedStyle(o), rs = [...rg.getClientRects()].filter(x => x.width > 0), wide = o.hasAttribute("data-wide"), x0 = Math.min(...rs.map(x => x.left), ...(wide ? [B.left] : [])), x1 = Math.max(...rs.map(x => x.right)), rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
          const contentMid = R.left + parseFloat(oc.paddingLeft) + (R.width - parseFloat(oc.paddingLeft) - parseFloat(oc.paddingRight)) / 2;   // C1 beside reserves the key slot in the right padding: content centres in its content box
          return { cs: o.closest(".choices").dataset.cs, wide, lx: +(B.left - R.left).toFixed(1), ly: +(B.top - R.top).toFixed(1), cdx: +(((x0 + x1) / 2) - contentMid).toFixed(1), tcdx: +(((x0 + x1) / 2) - (R.left + R.width / 2)).toFixed(1), rgap: +(R.right - o.querySelector(".txt").getBoundingClientRect().right).toFixed(1), sym: +(parseFloat(oc.paddingLeft) + parseFloat(oc.gridTemplateColumns) + parseFloat(oc.columnGap)).toFixed(1), rem, key: o.closest(".choices").dataset.key }; };
        // a zero-size inline-block at the start of an element: its bottom edge is that line's baseline
        const base = el => { const s = document.createElement("span"); s.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline"; el.insertBefore(s, el.firstChild); const y = s.getBoundingClientRect().bottom; s.remove(); return y; };
        const bodyW = getComputedStyle(document.body).fontWeight;
        return { bodyW, rows: [...document.querySelectorAll("#q .opt")].map(o => { const t = o.querySelector(".txt"), b = o.querySelector(".badge"), lh = parseFloat(getComputedStyle(t).lineHeight), tb = t.querySelector("p") || t;
          return { l: o.dataset.l, fw: getComputedStyle(t).fontWeight, fs: getComputedStyle(t).fontSize, lfs: getComputedStyle(b).fontSize, lcol: getComputedStyle(b).color, ff: getComputedStyle(b).fontFamily === getComputedStyle(t).fontFamily, lines: Math.round(t.getBoundingClientRect().height / lh), dy: +(base(b) - base(tb)).toFixed(2), ...corner(o) }; }) };
      });
      // INK centres on pixels (Tony Nov 27: judge by eye + centred axis): the letter's ink vs the first line's ink (rows down to its baseline, so descenders do not drag the centre)
      for (const r of res.rows.filter(r => r.cs !== "math")) {
        await p.evaluate(l => document.querySelector(`#q .opt[data-l="${l}"]`).scrollIntoView({ block: "center" }), r.l);
        const g = await p.evaluate(l => { const o = document.querySelector(`#q .opt[data-l="${l}"]`), t = o.querySelector(".txt"), b = o.querySelector(".badge"), tb = t.querySelector("p") || t;
          const s = document.createElement("span"); s.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline"; tb.insertBefore(s, tb.firstChild); const bl = s.getBoundingClientRect().bottom; s.remove();
          const R = o.getBoundingClientRect(), T = t.getBoundingClientRect(), B = b.getBoundingClientRect();
          return { x: R.x, y: R.y, w: R.width, h: R.height, bl: bl - R.y, tx0: T.left - R.x, tx1: T.right - R.x, ty0: T.top - R.y, bx0: B.left - R.x, bx1: B.right - R.x, by0: B.top - R.y, by1: B.bottom - R.y }; }, r.l);
        const b64 = (await p.screenshot({ clip: { x: g.x, y: g.y, width: g.w, height: g.h } })).toString("base64");
        const { L, Tc } = await scan(p, b64, g);
        r.inkDy = L && Tc ? +(((L[0] + L[1]) / 2) - ((Tc[0] + Tc[1]) / 2)).toFixed(2) : null;
      }
      console.log("      body " + res.bodyW + " | " + res.rows.map(r => `${r.l}:${r.fw}/${r.fs}/letter ${r.lfs}/${r.lines}L/dy${r.dy}/ink${r.inkDy}`).join(" "));
      if (process.env.SHOTS) { mkdirSync(process.env.SHOTS, { recursive: true }); await p.evaluate(() => document.querySelector("#q .choices").scrollIntoView({ block: "center" })); await p.screenshot({ path: join(process.env.SHOTS, `${code}-${w}.png`) }); }
      await p.context().close();
      assert.ok(res.rows.every(r => r.fw === res.bodyW), "tile weight != body weight " + res.bodyW + ": " + JSON.stringify(res.rows.map(r => [r.l, r.fw])));
      assert.ok(res.rows.every(r => Math.abs(parseFloat(r.lfs) - 0.8 * parseFloat(r.fs)) <= .05 && r.ff), "the letter is the ONE shared answer letter (LETTER-STEP-1): one Major Third step below the words (--ans-letter-fs = --fs--1), in their family: " + JSON.stringify(res.rows.map(r => [r.l, r.lfs, r.fs, r.ff])));
      assert.ok(res.rows.every(r => r.lcol === "rgb(100, 114, 154)"), "the letter ink is --ink-letter #64729a (dimmer than the Q-number #7a8aae): " + JSON.stringify(res.rows.map(r => [r.l, r.lcol])));
      const txt = res.rows.filter(r => r.cs !== "math"), mth = res.rows.filter(r => r.cs === "math");
      assert.ok(txt.every(r => r.inkDy !== null && Math.abs(r.inkDy) <= 1 && Math.abs(r.dy) <= 1), "TEXT: letter ink centre off the first-line ink centre by > 1px (or baseline > 1px): " + JSON.stringify(txt.filter(r => r.inkDy === null || Math.abs(r.inkDy) > 1 || Math.abs(r.dy) > 1)));
      assert.ok(txt.every(r => r.lx <= 36 && r.key === "beside" && Math.abs(r.rgap - 5.5 * r.rem) <= 2), "TEXT: C1 beside reserves the right 5.5rem (4rem key + .5rem seam + 1rem air) in the whole tile before pick; letter stays in its column (lx <= 36): " + JSON.stringify(txt.map(r => [r.l, r.lx, r.rgap, +(5.5 * r.rem).toFixed(1), r.key])));
      assert.ok(mth.every(r => (r.wide || (r.lx <= 20 && r.ly <= 16)) && (r.lines > 1 || Math.abs(r.cdx) <= 1.5)), "MATH: mini letter top-left (a full-row tile: the letter joins the row), content (or the [letter + words] group) centred in its content box (<= 1.5px; C1 beside reserves the key slot in the right padding): " + JSON.stringify(mth.map(r => [r.l, r.wide, r.lx, r.ly, r.cdx, r.tcdx, r.key])));
    });
// REAL items, every content kind (Tony Nov 27): text wrapped to 2+ lines, code (`.ch code`, #767), KaTeX numbers / symbols / fraction, mixed text + KaTeX. Pixel ink scan (measure() above):
// words + code: letter ink centre == first-line cap-line ink centre (<= 1px); math: == the whole first-line ink centre (fraction, parens), exponents ignored. Weight == body everywhere.
const ITEMS = [["text, wrapped", "CSCI26_N4C"], ["code", "CSCI26_C2A"], ["code, 2 tiles", "CSCI26_CE25"], ["KaTeX + fraction", "CALC1_X2P"], ["KaTeX symbols", "CSCI26_D7N"], ["mixed text + KaTeX", "CSCI26_D4B"], ["text + KaTeX fraction", "CSCI26_N2A"]];
for (const [w, h] of [[390, 844], [1440, 900]])
  for (const [what, code] of ITEMS)
    await step(`${w}px real item ${code} (${what}): letter ink centre on the first line's ink centre (<= 1px), body weight`, async () => {
      const p = await open(code, w, h), rows = await measure(p), bodyW = await p.evaluate(() => getComputedStyle(document.body).fontWeight), cs = await p.evaluate(() => document.querySelector("#q .choices").dataset.cs);
      console.log("      " + rows.map(r => `${r.l}:${r.kind}/${r.lines}L cap${r.capDy} full${r.fullDy}`).join(" "));
      await p.context().close();
      assert.ok(rows.length >= 2, "no single-choice tiles measured");
      assert.ok(rows.every(r => r.fw === bodyW), "tile weight != body " + bodyW + ": " + JSON.stringify(rows.map(r => [r.l, r.fw])));
      if (cs === "math") { assert.ok(rows.every(r => Math.abs(parseFloat(r.lfs) - 0.8 * parseFloat(r.fs)) <= .05), "MATH tiles: the corner letter is one Major Third step below the words: " + JSON.stringify(rows.map(r => [r.l, r.lfs, r.fs]))); return; }   // MATH: the letter is in the corner, no first-line axis (the centred content is pinned in the synthetic step above)
      assert.ok(rows.every(r => Math.abs(parseFloat(r.lfs) - 0.8 * parseFloat(r.fs)) <= .05), "TEXT tiles: the letter is one Major Third step below the words: " + JSON.stringify(rows.map(r => [r.l, r.lfs, r.fs])));
      const bad = rows.filter(r => !(r.capDy !== null && Math.abs(r.capDy) <= 1) && !(r.kind === "math" && r.fullDy !== null && Math.abs(r.fullDy) <= 1));
      assert.equal(bad.length, 0, "letter ink centre off the first-line ink centre by > 1px: " + JSON.stringify(bad));
    });
await browser.close(); srv.kill();
if (fails) { console.log(fails + " FAIL"); process.exit(1); }
console.log("all ok");
