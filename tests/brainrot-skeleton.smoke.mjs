// BRAINROT-SKELETON smoke (PR-E, Nov 30): the docked v7 bento is all portrait 9:16, every tile's player is preloaded at mount
// (no data-src / loading="lazy" / IntersectionObserver loading), and each tile shows the splash's auto-skeleton block until ITS player
// reports playing. A tile whose embed 404s never plays, so it stays skeleton. Network is throttled with CDP Network.emulateNetworkConditions.
// The stub player speaks the YouTube IFrame postMessage protocol; it reports playing only when the test asks, so the skeleton state
// is deterministic (not a race with the clock). Own serve.py + a one-problem sugar bank; no request leaves for YouTube.
// usage: node tests/brainrot-skeleton.smoke.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp, freePort } from "./lib/boot.mjs";
import { settled } from "./lib/wait.mjs";
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || await freePort()), BASE = `http://localhost:${PORT}`;   // smokes lane runs shards in parallel: never a fixed port
const TMP = mkdtempSync(join(tmpdir(), "brainrot-skeleton-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const Q = "PHYS_DA1";
writeFileSync(join(BANKS, "BANK_DSK.json"), JSON.stringify({ v: 20261022, problems: [{ code: Q, type: "num", answer: "3", body: [{ type: "text", md: "What is 1 + 2?" }], noob: { tier: 1 }, saccharine: { title: "Sum", tip: "Add.", key: "$1+2$\nAnswer: 3" } }] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_FRONT: "BANK_DSK", STEM_FRONT_TITLE: "Exam", STEM_TODAY: "2026-10-23", STEM_TRIES: join(TMP, "tries.json") }, stdio: "ignore" });
await serverUp(BASE);

let fails = 0;
async function step(name, fn) { try { await fn(); console.log("ok  ", name); } catch (e) { fails++; console.log("FAIL", name, "\n     ", e.message.slice(0, 900)); } }
const b = await launchBrowser(pw, { args: ["--no-sandbox"] });

/* the stub player: answers the page's listening protocol; reports onStateChange 1 only on the test's test-play message, so a tile
   cannot become video before the test says so. A 404 embed is served by the route and never speaks. */
const stub = `<!doctype html><body style="margin:0;background:#14233a"><script>
const q = new URLSearchParams(location.search), id = location.pathname.split("/").pop(), origin = q.get("origin");
let slot = 0;
const post = (event, info) => parent.postMessage(JSON.stringify({ event, info, id: slot, channel: "widget" }), origin);
addEventListener("message", e => {
  let m; try { m = JSON.parse(e.data); } catch { return; }
  if (Number.isInteger(m.id)) slot = m.id;
  if (m.event === "listening") post("initialDelivery", {});
  if (m.event === "test-play") { post("onStateChange", 1); fetch("/__playing/" + id); }
});
</script></body>`;

const YT = "https://www.youtube-nocookie.com";
const cats = "abcdefgh".split("").map(x => [x.toUpperCase(), [[x.repeat(10) + "1", `Video ${x}`, 0]]]);
const dead = cats[0][1][0][0];

/* one desktop page on the sugar question; dead = an embed id whose route is a 404. -> { c, page, playing } */
async function open(deadId = null) {
  const c = await b.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: "block", reducedMotion: "reduce" });
  const playing = [];
  await c.route(/\/brainrot\.js(\?|$)/, async r => {
    const res = await r.fetch(), js = await res.text();
    const body = js.replace(/(\/\* list:start[^\n]*\n).*?(\n *\/\/ list:end)/s, (_, a, z) => `${a}  const CATS = ${JSON.stringify(cats)};${z}`);
    assert.notEqual(body, js, "the fixture CATS went in");
    await r.fulfill({ response: res, body });
  });
  await c.route(/youtube|ytimg|googlevideo/, async r => {
    const u = new URL(r.request().url());
    if (u.origin === YT && u.pathname.startsWith("/embed/")) {
      const id = u.pathname.split("/").pop();
      if (id === deadId) return r.fulfill({ status: 404, contentType: "text/html", body: "<!doctype html><title>404</title><body>gone</body>" });
      return r.fulfill({ contentType: "text/html", body: stub });
    }
    if (u.origin === YT && u.pathname.startsWith("/__playing/")) { playing.push(u.pathname.split("/").pop()); return r.fulfill({ body: "" }); }
    return r.abort();
  });
  await c.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-welcome-BANK_DSK", "1"); localStorage.setItem("stem-ui", "v7");
    for (const k of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + k, "9"); } catch { /* */ } });
  const page = await c.newPage();
  const cdp = await c.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 120, downloadThroughput: 2 * 1024 * 1024 / 8, uploadThroughput: 1 * 1024 * 1024 / 8, connectionType: "cellular3g" });
  await page.goto(BASE + "/?slow=0#" + Q, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("#ans", { timeout: 20000 });
  await page.waitForFunction(n => document.querySelectorAll("#rot.docked .duo:not(.dupe) .vid").length === n, 8, { timeout: 20000 });
  await settled(page, "#rot");
  return { c, page, playing };
}
const tiles = page => page.$$eval("#rot.docked .duo:not(.dupe) .vid", vs => vs.map(v => {
  const sk = v.querySelector(".sk"), f = v.querySelector("iframe"), r = v.getBoundingClientRect();
  const ss = sk && getComputedStyle(sk), fs = f && getComputedStyle(f);
  return { state: v.dataset.state, sk: !!sk && ss.display !== "none" && ss.visibility !== "hidden" && sk.getBoundingClientRect().width > 0,
    video: !!f && fs.visibility !== "hidden" && fs.display !== "none", bg: getComputedStyle(v).backgroundColor,
    ratio: r.height / r.width, src: !!f?.getAttribute("src"), lazy: f?.getAttribute("loading"), dataSrc: f?.getAttribute("data-src"),
    spin: !!v.querySelector('[class*="spin" i], [class*="loader" i], [class*="throbber" i], [role="progressbar"]') };
}));
const rects = page => page.$$eval("#rot.docked .duo:not(.dupe) .vid", es => es.map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom, r: r.right }; }));
const play = page => page.evaluate(() => document.querySelectorAll("#rot iframe").forEach(f => { try { f.contentWindow.postMessage(JSON.stringify({ event: "test-play" }), "https://www.youtube-nocookie.com"); } catch { /* 404 frame */ } }));
const until = async (get, what, tries = 80) => { for (let i = 0; i < tries; i++) { if (get()) return; await new Promise(r => setTimeout(r, 50)); } throw new Error("never came: " + what); };
const NO_BLACK_WHITE = ["rgb(0, 0, 0)", "rgb(255, 255, 255)"];

try {
  await step("throttled mount: all 8 tiles are preloaded (src, no lazy/data-src), portrait 9:16, splash auto-skeleton blocks; no spinner, no black/white box, no hole", async () => {
    const { c, page } = await open();
    const st = await tiles(page);
    assert.equal(st.length, 8, "8 docked tiles");
    for (const [i, t] of st.entries()) {
      assert.equal(t.state, "skeleton", `tile ${i} starts skeleton`);
      assert.ok(t.sk, `tile ${i} skeleton is visible`);
      assert.equal(t.video, false, `tile ${i} video is hidden while skeleton`);
      assert.ok(!NO_BLACK_WHITE.includes(t.bg), `tile ${i} background is a site token, not black/white: ${t.bg}`);
      assert.ok(t.ratio > 1.55 && t.ratio < 1.95, `tile ${i} is portrait ~9:16: ${t.ratio.toFixed(3)}`);
      assert.ok(t.src && !t.dataSrc && (!t.lazy || t.lazy === "eager"), `tile ${i} is preloaded at mount: src=${t.src} lazy=${t.lazy} data-src=${t.dataSrc}`);
      assert.equal(t.spin, false, `tile ${i} has no spinner`);
    }
    const duo = await page.$eval("#rot.docked .duo:not(.dupe)", e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; });
    const vs = await rects(page);
    const hit = (x, y) => vs.filter(v => x >= v.x - 4.5 && x <= v.r + 4.5 && y >= v.y - 4.5 && y <= v.b + 4.5).length;
    for (let y = duo.y + 2; y < duo.b; y += 4) for (let x = duo.x + 2; x < duo.r; x += 4) assert.ok(hit(x, y) >= 1, `a hole in the bento at ${Math.round(x)},${Math.round(y)}`);
    await c.close();
  });

  await step("after each tile's own player plays: every tile is the video, the skeleton is gone, and the XOR holds on every tile", async () => {
    const { c, page, playing } = await open();
    assert.ok((await tiles(page)).every(t => t.state === "skeleton"), "all skeleton before play");
    await play(page);
    await page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo:not(.dupe) .vid")].every(v => v.dataset.state === "video"), null, { timeout: 12000 });
    await until(() => new Set(playing).size === 8, "all 8 players reported playing");
    const st = await tiles(page);
    for (const [i, t] of st.entries()) {
      assert.equal(t.state, "video", `tile ${i} is video`);
      assert.equal(t.sk, false, `tile ${i} skeleton is gone`);
      assert.ok(t.video, `tile ${i} video is visible`);
      assert.equal(t.sk === false && t.video === true, true, `tile ${i} is exactly one state`);
    }
    assert.deepEqual([...new Set(playing)].sort(), cats.map(x => x[1][0][0]).sort(), "every tile's player reported playing");
    await c.close();
  });

  await step("a tile whose embed 404s never plays: it stays skeleton (iframe hidden) while the other 7 become video", async () => {
    const { c, page, playing } = await open(dead);
    await play(page);
    await page.waitForFunction(n => [...document.querySelectorAll("#rot.docked .duo:not(.dupe) .vid")].filter(v => v.dataset.state === "video").length === n, 7, { timeout: 12000 });
    await until(() => new Set(playing).size === 7, "the 7 good players reported playing");
    await page.waitForTimeout(600);   // keep: quiet window — the asserts below prove the 404 tile never flips after the others are up
    const st = await page.$$eval("#rot.docked .duo:not(.dupe) .vid", (vs, deadId) => vs.map(v => {
      const f = v.querySelector("iframe"), sk = v.querySelector(".sk");
      return { dead: f.src.includes("/embed/" + deadId), state: v.dataset.state, video: getComputedStyle(f).visibility !== "hidden",
        sk: getComputedStyle(sk).display !== "none" && sk.getBoundingClientRect().width > 0 };
    }), dead);
    const d = st.find(t => t.dead), good = st.filter(t => !t.dead);
    assert.ok(d, "the 404 tile is there");
    assert.equal(d.state, "skeleton", "the 404 tile stays skeleton");
    assert.equal(d.video, false, "the 404 tile's iframe stays hidden");
    assert.ok(d.sk, "the 404 tile's skeleton stays visible");
    assert.ok(good.every(t => t.state === "video" && t.video && !t.sk), "the other 7 are video, no skeleton");
    assert.ok(!playing.includes(dead), "the 404 tile never reported playing");
    await c.close();
  });
} finally { await b.close(); srv.kill(); }
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log("all ok");
