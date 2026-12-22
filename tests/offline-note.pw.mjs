// TQ-DD5C69: one calm note when our api fails (network TypeError or 502/503/504), gone on the next real answer.
// Own serve.py on a temp bank: node tests/offline-note.pw.mjs [port] [shots dir]   (pictures default .scratch/offline-note)
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8895", BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = process.argv[3] || join(ROOT, ".scratch", "offline-note");
mkdirSync(SHOTS, { recursive: true });
const TMP = mkdtempSync(join(tmpdir(), "offline-note-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const ch = (...m) => m.map((md, i) => ({ id: "abcde"[i], md }));
writeFileSync(join(BANKS, "BANK_ON01.json"), JSON.stringify({ v: 20261022, problems: [{ code: "CALC1_ON01", type: "mc", shuffle: false, body: [{ type: "text", md: "Pick a." }],
  choices: ch("one", "two", "three", "four", "five"), correct: "a", wrong: [{ choice: "b", hint: "QUACK. Not b." }] }] }));
const spawnSrv = () => spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "" }, stdio: "ignore" });
let srv = spawnSrv();
await serverUp(BASE);
const NOTE = "Site offline. Your scratchpad stays on this device.";
let failures = 0;
async function step(name, fn) { try { await fn(); console.log("ok  ", name); } catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 900)); } }
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
async function open(w, h, sw = false) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: sw ? "allow" : "block", ...(w < 600 || h < 600 ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off");
    for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-ui", "v7"); } catch { /* */ } });
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.goto(`${BASE}/#CALC1_ON01`);
  await p.waitForFunction(() => document.querySelector("#pcode")?.textContent === "CALC1_ON01" && !document.getElementById("freeze").hidden, null, { timeout: 10000 });
  await p.waitForFunction(() => !!document.querySelector(".stoast.on"), null, { timeout: 5000 }).catch(() => {});
  await p.evaluate(() => window.stemToast.clear());
  await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
  return { ctx, p, errs };
}
const state = p => p.evaluate(() => fetch("state/CALC1_ON01", { credentials: "same-origin" }).then(r => r.status).catch(() => -1));
const twoFrames = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const waitNote = p => p.waitForFunction(t => { const e = document.querySelector(".stoast.on"); return e && e.querySelector(".stoast-t")?.textContent === t; }, NOTE, { timeout: 5000 });
const waitGone = p => p.waitForFunction(t => { const e = document.querySelector(".stoast.on"); return !e || e.querySelector(".stoast-t")?.textContent !== t; }, NOTE, { timeout: 5000 });
const noteInfo = p => p.evaluate(txt => {
  const t = document.querySelector(".stoast.on"); if (!t || t.querySelector(".stoast-t")?.textContent !== txt) return null;
  const r = t.getBoundingClientRect(), x = t.querySelector(".stoast-x"), q = document.getElementById("q")?.getBoundingClientRect();
  const hits = [...document.querySelectorAll("button, a[href], input, textarea, select, [role=button], .opt")].filter(e => !t.contains(e) && !e.closest("[hidden], [inert]") && (!e.checkVisibility || e.checkVisibility({ opacityProperty: true, visibilityProperty: true })))
    .filter(e => { const b = e.getBoundingClientRect(); return b.width > 1 && b.height > 1 && b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom; }).map(e => e.id || e.className || e.tagName);
  return { text: t.querySelector(".stoast-t").textContent, row: t.classList.contains("stoast-v7"), duck: !!t.querySelector(".stoast-duck"), sub: !!t.querySelector(".stoast-s"), short: t.classList.contains("stoast-short"),
    x: x ? [x.getBoundingClientRect().width, x.getBoundingClientRect().height] : null, hits, rect: [r.left, r.top, r.right, r.bottom], qbottom: q && q.bottom };
}, NOTE);
await step("TQ-DD5C69: api TypeError or 502/503/504 shows one plain calm note; 4xx, abort, slow, static and other-host failures do not; any other answer clears it", async () => {
  const { ctx, p, errs } = await open(390, 844);
  let mode = "pass";
  await p.route("**/state/**", async r => {
    if (mode === "abort") return r.abort();
    if (mode === "slow") { await new Promise(ok => setTimeout(ok, 700)); mode = "pass"; return r.continue(); }
    if (["400", "404", "500", "502", "503", "504"].includes(mode)) return r.fulfill({ status: +mode, contentType: "application/json", body: "{}" });
    return r.continue();
  });
  mode = "404"; assert.equal(await state(p), 404); await twoFrames(p); assert.equal(await noteInfo(p), null, "404 must not show the note");
  mode = "abort"; await p.evaluate(() => fetch("state/CALC1_ON01", { credentials: "same-origin" }).catch(() => {})); await waitNote(p);   // the api's network TypeError
  mode = "pass"; await p.evaluate(() => fetch("health").then(r => r.status)); await waitGone(p);
  await p.evaluate(() => { const c = new AbortController(); const f = fetch("state/CALC1_ON01", { signal: c.signal }).catch(() => {}); c.abort(); return f; }); await twoFrames(p); assert.equal(await noteInfo(p), null, "AbortError must not show the note");
  mode = "slow"; const sp = state(p); await twoFrames(p); assert.equal(await noteInfo(p), null, "no note while a slow good request runs"); assert.equal(await sp, 200); assert.equal(await noteInfo(p), null, "no note on a slow good answer");
  await p.route("**/client/calc/cram.json", r => r.abort()); await p.evaluate(() => fetch("client/calc/cram.json").catch(() => {})); await twoFrames(p); assert.equal(await noteInfo(p), null, "a static file failure must not show the note");
  await p.evaluate(() => fetch("http://127.0.0.1:1/state/CALC1_ON01").catch(() => {})); await twoFrames(p); assert.equal(await noteInfo(p), null, "another host's failure must not show the note");
  // a 502 note stays through a non-API same-origin answer (static file); only an API answer clears it
  mode = "502"; assert.equal(await state(p), 502); await waitNote(p);
  const st = await p.evaluate(() => fetch("index.html", { credentials: "same-origin" }).then(r => r.status));
  assert.equal(st, 200); await twoFrames(p);
  assert.ok(await noteInfo(p), "a non-API same-origin answer must not clear the note");
  const info = await noteInfo(p);
  assert.ok(info, "502 shows the note"); assert.equal(info.text.length <= 60, true, "copy <= 60 chars: " + info.text.length);
  assert.equal(info.row || info.duck || info.sub, false, "plain one-line toast, no duck/sub: " + JSON.stringify(info));
  assert.ok(info.x && info.x[0] >= 44 && info.x[1] >= 44, "close button present: " + JSON.stringify(info.x));
  assert.deepEqual(info.hits, [], "note covers no live control: " + JSON.stringify(info.hits));
  await p.evaluate(() => fetch("health").then(r => r.status)); await waitGone(p);
  mode = "503"; assert.equal(await state(p), 503); await waitNote(p); mode = "500"; assert.equal(await state(p), 500); await waitGone(p);   // a 500 is an answer (not 502/503/504): back
  mode = "504"; assert.equal(await state(p), 504); await waitNote(p); mode = "pass"; assert.equal(await p.evaluate(() => fetch("index.html").then(r => r.status)), 200); await twoFrames(p); assert.ok(await noteInfo(p), "static index answer does not clear the note"); assert.equal(await p.evaluate(() => fetch("health").then(r => r.status)), 200); await waitGone(p);   // an API answer clears it
  assert.deepEqual(errs, [], "no page errors");
  await ctx.close();
});
await step("point1: server dead behind a real service worker: a cached static file answer does not clear the offline note", async () => {
  const { ctx, p, errs } = await open(390, 844, true);
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true)); await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 });
  await p.waitForFunction(async () => { try { const c = await caches.open("stem-v4-shell"); return !!(await c.match(location.origin + "/client/calc/cram.json")); } catch { return false; } }, null, { timeout: 15000 });
  srv.kill(); await once(srv, "exit");
  try {
    await p.evaluate(() => fetch("state/CALC1_ON01", { credentials: "same-origin" }).catch(() => {})); await waitNote(p);
    const cached = await p.evaluate(async () => {
      const r = await fetch("client/calc/cram.json?offline-probe=" + Date.now(), { cache: "no-store" }), len = (await r.text()).length;
      return { status: r.status, len, controlled: !!navigator.serviceWorker.controller };
    });
    assert.equal(cached.controlled, true, "service worker controls the page: " + JSON.stringify(cached)); assert.equal(cached.status, 200, "the cached shell asset is answered while the server is dead: " + JSON.stringify(cached)); assert.ok(cached.len > 0, "cached asset has content");
    await twoFrames(p); assert.ok(await noteInfo(p), "a cached service-worker answer must not clear the offline note while the server is dead");
  } finally { srv = spawnSrv(); await serverUp(BASE); }
  assert.equal(await p.evaluate(() => fetch("health").then(r => r.status)), 200); await waitGone(p);
  assert.deepEqual(errs, [], "no page errors"); await ctx.close();
});
await step("AC4: real server killed: the note shows at 390 and 1280, stays past 4 s, close holds for the outage, server back clears it, a new outage shows it again", async () => {
  const a = await open(390, 844), b = await open(1280, 800);
  srv.kill(); await once(srv, "exit");
  const t0 = Date.now();
  await Promise.all([a.p, b.p].map(p => p.evaluate(() => fetch("state/CALC1_ON01", { credentials: "same-origin" }).catch(() => {}))));
  await Promise.all([waitNote(a.p), waitNote(b.p)]);
  console.log("     killed server -> note in", Date.now() - t0, "ms");
  for (const [pg, w] of [[a.p, 390], [b.p, 1280]]) {
    const info = await noteInfo(pg); assert.ok(info && info.hits.length === 0, `${w}: note visible clear of controls: ` + JSON.stringify(info && info.hits));
    await pg.waitForFunction(() => { const t = document.querySelector(".stoast.on"); return !!t && !t.getAnimations({ subtree: true }).length; }, null, { timeout: 3000 });
    await pg.screenshot({ path: join(SHOTS, `offline-note-${w}.png`) });
  }
  await a.p.evaluate(() => { window.__noteAt = performance.now(); });
  await a.p.waitForFunction(() => performance.now() - window.__noteAt > 4200, null, { timeout: 7000 });
  assert.ok(await noteInfo(a.p), "the note stays past the ordinary 4 s toast life");
  await a.p.click(".stoast.on .stoast-x");
  await waitGone(a.p);
  await a.p.evaluate(() => fetch("state/CALC1_ON01", { credentials: "same-origin" }).catch(() => {})); await twoFrames(a.p);
  assert.equal(await noteInfo(a.p), null, "closed note stays closed for this outage");
  srv = spawnSrv(); await serverUp(BASE);
  await Promise.all([a.p, b.p].map(p => p.evaluate(() => fetch("health").then(r => r.status))));
  await waitGone(b.p);
  assert.equal(await noteInfo(a.p), null, "no note after server back when it was closed");
  srv.kill(); await once(srv, "exit");
  await a.p.evaluate(() => fetch("state/CALC1_ON01", { credentials: "same-origin" }).catch(() => {})); await waitNote(a.p);
  srv = spawnSrv(); await serverUp(BASE);
  await a.p.evaluate(() => fetch("health").then(r => r.status)); await waitGone(a.p);
  assert.deepEqual([...a.errs, ...b.errs], [], "no page errors");
  await a.ctx.close(); await b.ctx.close();
});
await browser.close(); srv.kill();
console.log(failures ? `\n${failures} failed` : "\nall offline-note checks passed");
process.exit(failures ? 1 : 0);
