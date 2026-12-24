// KIND-DRAW: real cluck.js fresh Diagram draw-in (6 kinds), cleanup/fallback, old figure timing, lazy v6 fonts.
// Standalone proof for part 1; part 3 wires the new tests into run-all/CI. Usage: node tests/kind-draw.pw.mjs
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { freePort, serverUp } from "./lib/boot.mjs";
import { CASES, gatePrograms, ROOT } from "./fixtures/kind-mock/cases.mjs";
import { pixelDiff } from "./fixtures/kind-mock/geometry.mjs";
import { settled } from "./lib/wait.mjs";
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }
let port; do { port = await freePort(); } while (port < 8900);
const BASE = `http://127.0.0.1:${port}`, TMP = join(ROOT, ".scratch", "kind-draw-tmp"); mkdirSync(TMP, { recursive: true });
const srv = spawn("python3", [join(ROOT, "server/http_server/serve.py"), String(port)], { env: { ...process.env, STEM_TODAY: "2026-10-23", STEM_TRIES: join(TMP, `tries-${process.pid}.json`), OPENROUTER_API_KEY: "" }, stdio: "ignore" });
await serverUp(BASE);
const ALLPROGS = gatePrograms(), RUN = CASES.filter((c, i) => CASES.findIndex(x => x.K === c.K) === i), PROGS = RUN.map(c => ALLPROGS[CASES.indexOf(c)]), BODY = p => "Here it is:\n```openui\n" + p + "\n```\n";
const FONT_RE = /(space-grotesk-latin-var|geist-mono-latin-wght-normal)\.woff2/;
const init = ctx => ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch {} });
const P = [{ code: "KDR_MCQ", title: "Practice, Question 1", type: "mc", how: "Pick one", wish: true, body: [{ type: "text", md: "A ball drops from rest. Which is true?" }], choices: ["a", "b", "c", "d"].map(id => ({ id, md: `Choice ${id.toUpperCase()}, a sentence about the ball` })) }];
async function openReply(browser, prog, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: o.width || 1280, height: o.height || (o.width ? 844 : 900) }, deviceScaleFactor: o.dsf || 1, serviceWorkers: "block", reducedMotion: o.reduced ? "reduce" : "no-preference" });
  await init(ctx); if (o.hidden) await ctx.addInitScript(() => Object.defineProperty(document, "hidden", { configurable: true, get: () => true }));
  const box = { asks: 0, fonts: [], kinds: [], stalled: [] }, page = await ctx.newPage();
  page.on("request", r => { if (FONT_RE.test(r.url())) box.fonts.push(r.url()); if (/\/kind-[\w-]+\.js|v6-diagram\.css/.test(r.url())) box.kinds.push(r.url()); });
  if (o.fonts === "abort") await ctx.route(FONT_RE, r => r.abort());
  if (o.fonts === "stall") await ctx.route(FONT_RE, r => { box.stalled.push(r); });
  await ctx.route("**/b/BANK_KIND1.json", r => r.fulfill({ json: { code: "BANK_KIND1", problems: P, marks: {}, at: "KDR_MCQ" } }));
  await ctx.route("**/state/**", r => r.fulfill({ status: 404, body: "{}" }));
  await ctx.route("**/check", r => r.fulfill({ json: { verdict: "wrong", triesLeft: 2 } }));
  if (o.body !== null) await ctx.route("**/explain", r => { box.asks++; return r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", headers: { "X-Cluck-Reveal": "0" }, body: prog }); });
  return { ctx, page, box };
}
async function wrongAsk(page) {
  await page.goto(BASE + "/#BANK_KIND1");
  await page.waitForFunction(() => document.querySelector("#pcode")?.textContent === "KDR_MCQ", null, { timeout: 10000 });
  await page.waitForFunction(() => !document.querySelector("#qnav").hidden, null, { timeout: 8000 });
  await page.waitForSelector('#q .opt[data-id="b"]', { timeout: 8000 });
  await page.click('#q .opt[data-id="b"]'); await page.click('#q .ch[data-id="b"] .send');
  await page.waitForSelector(':is(#wish:not([hidden]), .rbox) .wchip, .cl-peek .cl-cta, #cluck .wtext', { timeout: 8000 });
  if (!(await page.locator("#cluck .wtext").count())) await page.click(':is(#wish:not([hidden]), .rbox) .wchip, .cl-peek .cl-cta');
  await page.waitForSelector("#cluck .wtext", { timeout: 8000 }); await page.evaluate(() => document.querySelector("#cluck .wtext")?.click());
}
const fig = page => page.evaluate(() => {
  const h = document.querySelector("#cluck .wtext .vw-fig"); if (!h) return null;
  const svg = h.querySelector("svg"); if (!svg) return null;
  const as = h.getAnimations ? h.getAnimations({ subtree: true }) : [];
  return { n: as.length, running: as.filter(a => a.playState === "running").length, total: document.getAnimations().length,
    html: svg.outerHTML.replace(/ data-drawn=""/g, "").replace(/kf-p-pie-\d+-/g, "kf-p-pie-N-"), inline: [...svg.querySelectorAll("*")].filter(e => e.style.strokeDashoffset || e.style.strokeDasharray || e.getAttribute("pathLength") || e.classList.contains("it") || e.classList.contains("ln") || e.tagName === "tspan").length };
});
const waitFig = async (page, o = {}) => {
  await page.waitForSelector("#cluck .wtext .vw-fig svg", { timeout: 10000 });
  if (o.running) await page.waitForFunction(() => { const h = document.querySelector("#cluck .wtext .vw-fig"); return h && h.getAnimations && h.getAnimations({ subtree: true }).some(a => a.playState === "running"); }, null, { timeout: 2500 });
  else await page.evaluate(async () => { await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });
  return fig(page);
};
let failures = 0;
async function step(name, fn) { try { const x = await fn(); console.log("ok  ", name, x ? JSON.stringify(x) : ""); } catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message || e).slice(0, 700)); } }
const browser = await launchBrowser(pw, { motion: true, args: ["--no-sandbox"] });
try {
  const fresh = {};
  for (let i = 0; i < RUN.length; i++) await step(`fresh ${RUN[i].id} through cluck.js: >0 running animations, final svg clean`, async () => {
    const { ctx, page, box } = await openReply(browser, BODY(PROGS[i]));
    await wrongAsk(page); const m = await waitFig(page, { running: true });
    assert.ok(m && m.running > 0, `fresh ${RUN[i].id}: ${m ? m.running : 0} running animations`);
    const before = m.html;
    await page.waitForFunction(() => { const h = document.querySelector("#cluck .wtext .vw-fig"); return h && h.getAnimations && h.getAnimations({ subtree: true }).length === 0; }, null, { timeout: 8000 });
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const end = await fig(page); assert.equal(end.inline, 0, `${RUN[i].id}: transient motion DOM left (${end.inline})`);
    const again = await page.evaluate(async () => { const D = await import("/client/cluck/figures/drawin.js"); return D.drawIn(document.querySelector("#cluck .wtext"), { fresh: true }).total; });
    const after = await fig(page);
    assert.equal(again, 0, `${RUN[i].id}: the same reply drawn again ${again}`);
    assert.equal(after.running, 0, `${RUN[i].id}: same reply drawn again has running animations`);
    fresh[RUN[i].id] = { end, before, page, ctx, box };
    return { running: m.running, finalHtmlLen: end.html.length };
  });
  await step("AC4: after draw-in svg byte-equal to no-motion svg (no data-drawn)", async () => {
    for (const c of RUN) {
      const f = fresh[c.id]; assert.ok(f, `${c.id}: no fresh run`);
      const stat = await f.page.evaluate(async prog => {
        const V = await import("/client/cluck/openui_views/views.js");
        const h = document.createElement("div"); h.className = "wtext"; h.style.cssText = "position:fixed;left:-9999px;top:0;width:500px"; document.body.append(h);
        V.render(prog, h, {}); for (let i = 0; i < 200 && !h.querySelector(".vw-fig svg"); i++) await new Promise(r => setTimeout(r, 10));
        const svg = h.querySelector(".vw-fig svg"); const out = svg ? svg.outerHTML.replace(/ data-drawn=""/g, "").replace(/kf-p-pie-\d+-/g, "kf-p-pie-N-") : "";
        h.remove(); return out;
      }, PROGS[RUN.indexOf(c)]);
      assert.ok(stat.length > 50, `${c.id}: static svg missing`);
      assert.equal(f.end.html, stat, `${c.id}: final svg differs from static (transient split/dash/class/style left)`);
    }
  });
  for (const [width, want] of [[360, 320], [390, 336]]) await step(`real sheet on a ${width} phone: all six kinds ${want} wide, 0 px sideways, no word cut by the edge`, async () => {
    const seen = {};
    for (let i = 0; i < RUN.length; i++) {
      const { ctx, page } = await openReply(browser, BODY(PROGS[i]), { reduced: true, width }); await wrongAsk(page); await waitFig(page);
      seen[RUN[i].K] = await page.evaluate(() => {
        const h = document.querySelector("#cluck .wtext .vw-fig"), svg = h.querySelector("svg"), b = svg.getBoundingClientRect(), f = h.getBoundingClientRect(), v = svg.viewBox.baseVal;
        return { column: Math.round(h.clientWidth * 10) / 10, wide: Math.round(b.width * 10) / 10, side: h.scrollWidth - h.clientWidth, page: document.documentElement.scrollWidth - innerWidth, shape: Math.abs(b.height / b.width - v.height / v.width) < .01,
          cut: [...svg.querySelectorAll("text")].filter(t => { const r = t.getBoundingClientRect(); return r.left < f.left - .5 || r.right > f.right + .5; }).map(t => t.textContent) };
      }); await ctx.close();
    }
    assert.equal(Object.keys(seen).length, 6); const bad = Object.entries(seen).filter(([, m]) => m.wide !== want || m.side > 0 || m.page > 0 || !m.shape || m.cut.length);
    assert.deepEqual(bad.map(([k, m]) => `${k} ${JSON.stringify(m)}`), []); return Object.fromEntries(Object.entries(seen).map(([k, m]) => [k, `${m.wide}/${m.column}`]));
  });
  await step("real reply at 390: the drawing in the message = the locked reference, all six kinds, 0 wrong pixels", async () => {
    const pics = ["Flowchart-next", "State-next", "Sequence-next", "Mindmap-next", "Timeline-together-6", "Pie-5-touch"], got = {}, sand = await (await browser.newContext()).newPage();
    const font = readFileSync(join(ROOT, "tests/fixtures/kind-mock/fonts.css"), "utf8");
    for (const id of pics) {
      const { ctx, page } = await openReply(browser, BODY(ALLPROGS[CASES.findIndex(c => c.id === id)]), { reduced: true, width: 390, height: 1500, dsf: 2 }); await wrongAsk(page); await waitFig(page); await settled(page, "#cluck"); await page.evaluate(() => document.fonts.ready.then(() => 0));
      // the drawing stays where it is, all rules of the app apply. For the shot only: the sheet's scroll fade (mask) off, everything else invisible, the figure on a whole pixel
      const b = await page.evaluate(async () => {
        const v = document.querySelector("#cluck .wtext .vw-fig svg"), f = v.closest(".vw-fig"); for (let e = f; e; e = e.parentElement) { e.style.setProperty("mask", "none", "important"); e.style.setProperty("overflow", "visible", "important"); }
        document.head.append(Object.assign(document.createElement("style"), { textContent: "*,*::before,*::after{visibility:hidden!important}#cluck .wtext .vw-fig,#cluck .wtext .vw-fig svg,#cluck .wtext .vw-fig svg *{visibility:visible!important}" }));
        const a = v.getBoundingClientRect(); f.style.position = "relative"; f.style.left = Math.ceil(a.left) - a.left + "px"; f.style.top = Math.ceil(a.top) - a.top + "px"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const { x, y, width: w, height: h } = v.getBoundingClientRect(); return { x, y, w, h };
      });
      const shot = async () => (await page.screenshot({ clip: { x: b.x, y: b.y, width: Math.ceil(b.w), height: Math.ceil(b.h) } })).toString("base64"), build = await shot();
      // the reference at the same place in the same message, so both get the same text smoothing (CI has rgb sub-pixel text). A shadow root keeps the app's rules off it
      const a = await page.evaluate(async ({ svg, font, w, h }) => {
        const had = document.fonts.size, want = font.split("@font-face").length - 1; document.head.append(Object.assign(document.createElement("style"), { textContent: font })); const v = document.querySelector("#cluck .wtext .vw-fig svg"), host = document.createElement("div"); host.style.cssText = `display:block;width:${w}px;height:${h}px`;
        host.attachShadow({ mode: "open" }).innerHTML = "<style>:host{all:initial}svg{display:block;width:100%;height:auto;visibility:visible;overflow:visible}</style>" + svg; v.after(host); v.style.setProperty("display", "none", "important");
        const F = [...document.fonts], got = F.length - had; await Promise.all(F.map(f => f.load().catch(() => 0))); const lost = F.filter(f => f.status !== "loaded").map(f => f.family); if (!want || got !== want || lost.length) throw new Error(`reference fonts: ${got} of ${want} found, not loaded: ${lost.join(", ")}`); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const r = host.shadowRoot.querySelector("svg").getBoundingClientRect(), W = 21 * parseFloat(getComputedStyle(document.documentElement).fontSize); return { box: [r.x, r.y, r.width, r.height], w: W, h: r.height * W / r.width };   // w, h = the reference at 21rem
      }, { svg: readFileSync(join(ROOT, "tests/fixtures/kind-mock", `ref-${id}.svg`), "utf8"), font, w: b.w, h: b.h });
      assert.ok([b.x, b.y, b.w, b.h].every((n, k) => Math.abs(n - a.box[k]) <= .01), `${id}: the reference box ${a.box} is not the box of the build ${[b.x, b.y, b.w, b.h]}`); got[id] = Math.abs(a.w - b.w) < .6 && Math.abs(a.h - b.h) < .6 ? await sand.evaluate(pixelDiff, { a: await shot(), b: build }) : `size ${b.w}x${b.h} for ${a.w}x${a.h}`; await ctx.close();
    }
    await sand.context().close(); assert.deepEqual(got, Object.fromEntries(pics.map(id => [id, 0]))); return got;
  });
  const TL = RUN.findIndex(c => c.K === "Timeline");
  for (const [kind, i, name, o] of [["Flowchart", 0, "reduced motion", { reduced: true }], ["Flowchart", 0, "hidden page", { hidden: true }], ["Timeline", TL, "reduced motion", { reduced: true }]]) await step(`fresh ${kind} ${name}: 0 running animations`, async () => {
    const { ctx, page } = await openReply(browser, BODY(PROGS[i]), o);
    await wrongAsk(page); const m = await waitFig(page);
    assert.equal(m.running, 0, `${name}: ${m.running} running animations`); assert.equal(m.inline, 0, `${name}: dash left`); await ctx.close();
  });
  await step("cached reply (reload): 0 running animations and no new /explain", async () => {
    const { ctx, page, box } = await openReply(browser, BODY(PROGS[0]));
    await wrongAsk(page); await waitFig(page, { running: true });
    await page.waitForFunction(() => !document.querySelector("#cluck .wcaret") && /Here it is/.test(document.querySelector("#cluck .wtext")?.textContent || "") && !!localStorage.getItem("stem-cluck"), null, { timeout: 10000 });
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => document.querySelector("#pcode")?.textContent === "KDR_MCQ", null, { timeout: 10000 });
    await page.waitForFunction(() => !document.querySelector("#qnav").hidden, null, { timeout: 8000 });
    await page.evaluate(() => window.stemCluckAsk?.enter?.());
    const m = await waitFig(page);
    assert.equal(box.asks, 1, `cached reply asked /explain again (${box.asks})`); assert.equal(m.running, 0, `cached reply has ${m.running} running animations`); assert.equal(m.inline, 0, "cached reply left inline dash");
    await ctx.close();
  });
  await step("AC5 Geometry/Graph animation count + total time unchanged from start", async () => {
    const PAGE = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/client/answer/drill_core/app.css"><link rel="stylesheet" href="/client/cluck/openui_views/views.css"><style>html,body{margin:0;padding:0}</style></head><body class="ai-skin ai-box"><div id="mount" class="vw"></div><script type="module">import { render } from "/client/cluck/openui_views/views.js"; window.__render = p => render(p, document.getElementById("mount"), {});</script></body></html>`;
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", reducedMotion: "no-preference" }); await init(ctx);
    const page = await ctx.newPage(); await page.route(BASE + "/__kd_measure__.html", r => r.fulfill({ contentType: "text/html", body: PAGE }));
    await page.goto(BASE + "/__kd_measure__.html"); await page.waitForFunction(() => !!window.__render);
    const SRC = { Geometry: 'root = View([g])\ng = Geometry("A 0,0; B 3,0; C 3,4", ["seg(A,B)", "seg(B,C)", "seg(C,A)", "right(B,A,C)"], "t")', Graph: 'root = View([g])\ng = Graph("A 48 100, B 160 48, C 160 150", "A-B, A-C")' };
    const WANT = { Geometry: { n: 11, total: 1138.8684538492269 }, Graph: { n: 9, total: 724.6909899717293 } };
    for (const [k, src] of Object.entries(SRC)) {
      const r = await page.evaluate(async src => {
        const V = await import("/client/cluck/openui_views/views.js"), D = await import("/client/cluck/figures/drawin.js"), m = document.getElementById("mount"); m.replaceChildren(); V.render(src, m, {});
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const ph = m.querySelector(".vw-fig") || m, out = D.drawIn(ph, { fresh: true }); await new Promise(r => requestAnimationFrame(r));
        return { total: out.total, n: ph.getAnimations({ subtree: true }).length };
      }, src);
      assert.equal(r.n, WANT[k].n, `${k} animations ${r.n} != ${WANT[k].n}`); assert.ok(Math.abs(r.total - WANT[k].total) < 0.01, `${k} total ${r.total} != ${WANT[k].total}`);
    }
    await ctx.close();
  });
  await step("AC6 fonts: no Diagram = the two preloads, each once, no kind-*.js, no v6-diagram.css; with Diagram each once in all; offline and stalled font still draw", async () => {
    const { ctx, page, box } = await openReply(browser, null);
    await page.goto(BASE + "/#BANK_KIND1"); await page.waitForFunction(() => document.querySelector("#pcode")?.textContent === "KDR_MCQ", null, { timeout: 10000 });
    await page.waitForFunction(() => !document.querySelector("#qnav").hidden, null, { timeout: 8000 });
    await page.waitForLoadState("networkidle");
    assert.deepEqual(box.fonts.map(u => new URL(u).pathname).sort(), ["geist-mono-latin-wght-normal", "space-grotesk-latin-var"].map(f => `/client/vendor/fonts/${f}.woff2`), "no Diagram page: the two preloads, each once");
    assert.deepEqual(box.kinds, [], "no Diagram page loaded diagram code"); assert.equal(await page.locator('link[href*="v6-diagram.css"]').count(), 0, "no Diagram page linked v6-diagram.css"); await ctx.close();
    const f = fresh["Flowchart-rest"]; assert.ok(f && f.box, "fresh box");
    const counts = k => f.box.fonts.filter(u => u.includes(k)).length;
    assert.equal(counts("space-grotesk-latin-var"), 1, "Space Grotesk requests " + counts("space-grotesk-latin-var"));
    assert.equal(counts("geist-mono-latin-wght-normal"), 1, "Geist Mono requests " + counts("geist-mono-latin-wght-normal"));
    for (const mode of ["abort", "stall"]) {
      const r = await openReply(browser, BODY(PROGS[0]), { fonts: mode }); await wrongAsk(r.page);
      await r.page.waitForSelector("#cluck .wtext .vw-fig svg", { timeout: 10000 });
      await r.page.waitForFunction(() => { const h = document.querySelector("#cluck .wtext .vw-fig"); return h && h.getAnimations && h.getAnimations({ subtree: true }).length === 0; }, null, { timeout: 8000 });
      const m = await r.page.evaluate(() => {
        const h = document.querySelector("#cluck .wtext .vw-fig"), svg = h.querySelector("svg"), b = svg.getBoundingClientRect(), vis = [...svg.querySelectorAll("path,rect,text,circle,polygon")].filter(e => +getComputedStyle(e).opacity > 0).length;
        return { w: b.width, h: b.height, vis: getComputedStyle(svg).visibility, op: getComputedStyle(svg).opacity, shown: vis };
      });
      assert.ok(m.w > 20 && m.h > 20 && m.vis === "visible" && +m.op > 0 && m.shown > 0, `${mode} font drawing hidden ${JSON.stringify(m)}`);
      for (const x of r.box.stalled) await x.abort().catch(() => {}); await r.ctx.close();
    }
  });
  await step("cleanup on cancel / browser stop, and planted motion error shows whole drawing", async () => {
    const PAGE = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/client/answer/drill_core/app.css"><link rel="stylesheet" href="/client/cluck/openui_views/views.css"><style>html,body{margin:0;padding:0}</style></head><body class="ai-skin ai-box"><div id="mount" class="vw"></div></body></html>`;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block", reducedMotion: "no-preference" }); await init(ctx);
    const page = await ctx.newPage(); await page.route(BASE + "/__kd_direct__.html", r => r.fulfill({ contentType: "text/html", body: PAGE }));
    await page.goto(BASE + "/__kd_direct__.html");
    const out = await page.evaluate(async prog => {
      const V = await import("/client/cluck/openui_views/views.js"), D = await import("/client/cluck/figures/drawin.js"), m = document.getElementById("mount");
      const norm = s => s.outerHTML.replace(/ data-drawn=""/g, "");
      const render = async h => { V.render(prog, h, {}); for (let i = 0; i < 400 && !h.querySelector(".vw-fig svg"); i++) await new Promise(r => setTimeout(r, 10)); return h.querySelector(".vw-fig svg"); };
      const statHost = document.createElement("div"); statHost.className = "wtext"; document.body.append(statHost); const svg0 = await render(statHost); const want = norm(svg0); statHost.remove();
      const res = {}, mk = () => { const h = document.createElement("div"); h.className = "wtext"; document.body.append(h); return h; };
      let h = mk(); await render(h); let r = D.drawIn(h, { fresh: true }); r.cancel(); await new Promise(r => requestAnimationFrame(r));
      res.cancelEq = norm(h.querySelector(".vw-fig svg")) === want; res.cancelAnim = h.getAnimations({ subtree: true }).length; h.remove();
      h = mk(); await render(h); r = D.drawIn(h, { fresh: true });
      for (let i = 0; i < 100 && !h.getAnimations({ subtree: true }).length; i++) await new Promise(r => requestAnimationFrame(r));
      for (const a of h.getAnimations({ subtree: true })) a.cancel(); await new Promise(r => requestAnimationFrame(r));
      res.stopEq = norm(h.querySelector(".vw-fig svg")) === want; res.stopAnim = h.getAnimations({ subtree: true }).length; h.remove();
      h = mk(); await render(h); const anim = Element.prototype.animate; Element.prototype.animate = () => { throw new Error("planted"); };
      let threw = false; try { D.drawIn(h, { fresh: true }); } catch { threw = true; } Element.prototype.animate = anim; await new Promise(r => requestAnimationFrame(r));
      res.errorShown = norm(h.querySelector(".vw-fig svg")) === want; res.errorThrew = threw; res.errorAnim = h.getAnimations({ subtree: true }).length; h.remove();
      return res;
    }, PROGS[0]);
    assert.deepEqual(out, { cancelEq: true, cancelAnim: 0, stopEq: true, stopAnim: 0, errorShown: true, errorThrew: false, errorAnim: 0 });
    await ctx.close();
  });
} finally { await browser.close(); srv.kill(); }
console.log(failures ? `${failures} FAILED` : "all ok");
process.exit(failures ? 1 : 0);
