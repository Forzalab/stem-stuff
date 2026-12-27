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
   cannot become video before the test says so. A dead embed (code) reports onError and is served as a 404; the page swaps it to the
   same category's unused video, whose stub (code 0) can play. A dead stub never reports playing. */
const stub = (code = 0, auto = false) => `<!doctype html><body style="margin:0;background:#14233a"><script>
const q = new URLSearchParams(location.search), id = location.pathname.split("/").pop(), origin = q.get("origin");
let slot = 0, told = false, deaf = false;
const post = (event, info) => parent.postMessage(JSON.stringify({ event, info, id: slot, channel: "widget" }), origin);
addEventListener("message", e => {
  let m; try { m = JSON.parse(e.data); } catch { return; }
  if (Number.isInteger(m.id)) slot = m.id;
  if (m.event === "listening") post("initialDelivery", ${auto ? '{"playerState":1}' : "{}"});
  if (${code} && !told && m.event === "command" && m.func === "addEventListener" && m.args[0] === "onError") { told = true; post("onError", ${code}); fetch("/__told/" + id); }
  if (!${code} && m.event === "test-play") { post("onStateChange", 1); fetch("/__playing/" + id); }
  if (m.event === "test-deaf") deaf = true;   // pauses no longer reported
  if (m.event === "test-buffer") post("onStateChange", 3);
  if (m.event === "test-loop") for (const x of [-1, 3, 1]) post("onStateChange", x);   // the real player's own loop at the end of a video (filmed Dec 26)
  if (m.event === "test-error") post("onError", 150);
  if (m.event === "test-pause") post("onStateChange", 2);   // the browser's own pause, no command of ours
  if (m.event === "test-time") post("infoDelivery", { currentTime: m.currentTime, duration: m.duration, playbackRate: 1 });
  const log = what => fetch("/__log/" + what + "/" + q.get("start"));
  if (m.func === "addEventListener" && m.args[0] === "onError") log("heard");
  if (m.func === "setPlaybackRate") log("rate" + m.args[0]);
  if (m.func === "seekTo") log("seek" + m.args[0]);
  if (m.event === "test-stale") post("infoDelivery", { playerState: 1, currentTime: 2 });
  if (m.event === "test-ping") fetch("/__told/" + id);   // answered after every command sent before it
  if (m.event === "command" && m.func === "pauseVideo") { if (!${code} && !deaf) post("onStateChange", 2); fetch("/__paused/" + id); }
  if (m.event === "command" && m.func === "playVideo") { if (!${code}) post("onStateChange", 1); fetch("/__played/" + id); }
});
</script></body>`;

const YT = "https://www.youtube-nocookie.com";
const v = (id, short = 0) => [id, `Video ${id}`, short];
const catOf = (cats, id) => cats.findIndex(([, vs]) => vs.some(x => x[0] === id));
const cats = "abcdefgh".split("").map((x, i) => [x.toUpperCase(), [v(x.repeat(10) + "1", i % 2)]]);

/* one desktop page on the sugar question; cats = the fixture CATS, deadCats = category indexes whose FIRST requested video is served as
   a 404 stub that reports onError. -> { c, page, playing, seen } */
async function open(cats, deadCats = new Set(), autoCats = new Set(), parked = false, view = { viewport: { width: 1366, height: 768 } }, pic = null) {
  const c = await b.newContext({ ...view, serviceWorkers: "block", reducedMotion: "reduce" });
  const playing = [], seen = [], told = [], paused = [], played = [], log = [], deadIds = new Set();
  await c.route(/\/brainrot\.js(\?|$)/, async r => {
    const res = await r.fetch(), js = await res.text();
    const body = js.replace(/(\/\* list:start[^\n]*\n).*?(\n *\/\/ list:end)/s, (_, a, z) => `${a}  const CATS = ${JSON.stringify(cats)};${z}`);
    assert.notEqual(body, js, "the fixture CATS went in");
    await r.fulfill({ response: res, body });
  });
  await c.route(/youtube|ytimg|googlevideo/, async r => {
    const u = new URL(r.request().url());
    if (pic && u.hostname === "i.ytimg.com") return pic(r, u.pathname.split("/")[2], u.pathname);
    if (u.origin === YT && u.pathname.startsWith("/embed/")) {
      const id = u.pathname.split("/").pop(), cat = catOf(cats, id);
      const dead = deadCats.has(cat) && (deadIds.has(id) || !seen.some(x => catOf(cats, x) === cat));
      if (dead) deadIds.add(id);
      seen.push(id);
      return r.fulfill({ status: dead ? 404 : 200, contentType: "text/html", body: stub(dead ? 150 : 0, autoCats.has(cat)) });
    }
    if (u.origin === YT && u.pathname.startsWith("/__playing/")) { playing.push(u.pathname.split("/").pop()); return r.fulfill({ body: "" }); }
    if (u.origin === YT && u.pathname.startsWith("/__told/")) { told.push(u.pathname.split("/").pop()); return r.fulfill({ body: "" }); }
    if (u.origin === YT && u.pathname.startsWith("/__paused/")) { paused.push(u.pathname.split("/").pop()); return r.fulfill({ body: "" }); }
    if (u.origin === YT && u.pathname.startsWith("/__played/")) { played.push(u.pathname.split("/").pop()); return r.fulfill({ body: "" }); }
    if (u.origin === YT && u.pathname.startsWith("/__log/")) { log.push(u.pathname.split("/").slice(2).join(" ")); return r.fulfill({ body: "" }); }
    return r.abort();
  });
  await c.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-welcome-BANK_DSK", "1"); localStorage.setItem("stem-ui", "v7");
    for (const k of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + k, "9"); } catch { /* */ }
  window.__state1 = 0;
  addEventListener("message", e => { try { const m = JSON.parse(e.data), info = m && m.info;
    if ((m && m.event === "onStateChange" && info === 1) || ((m && (m.event === "initialDelivery" || m.event === "infoDelivery")) && info && typeof info === "object" && info.playerState === 1)) window.__state1++; } catch { /* */ } }); });
  if (parked) await c.addInitScript(() => { for (const [k, x] of [["stemBrainrotWanted", false], ["stemBrainrotWarm", true]]) Object.defineProperty(window, k, { get: () => () => x || !!window.__show, set() {} }); });   // sugar, just not now: built off screen
  const page = await c.newPage();
  await page.clock.install();
  const cdp = await c.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 120, downloadThroughput: 4 * 1024 * 1024 / 8, uploadThroughput: 1 * 1024 * 1024 / 8, connectionType: "cellular3g" });   // 4 not 2 Mbps: keeps the smoke proof under the 120 s worker limit
  await page.goto(BASE + "/?slow=0#" + Q, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("#ans", { timeout: 20000 });
  await page.waitForFunction(([n, sel]) => document.querySelectorAll(sel).length === n, [Math.min(8, cats.length), parked ? "#rot .vid" : "#rot.docked .duo .vid"], { timeout: 20000 });
  if (!parked) await settled(page, "#rot");
  return { c, page, playing, seen, told, paused, played, log };
}
const tiles = page => page.$$eval("#rot.docked .duo .vid", vs => vs.map(v => {
  const sk = v.querySelector(".sk"), f = v.querySelector("iframe:not(.back)"), r = v.getBoundingClientRect();
  const ss = sk && getComputedStyle(sk), fs = f && getComputedStyle(f);
  const block = sk && sk.querySelector(".auto-skeleton__block--media"), bs = block && getComputedStyle(block);
  return { state: v.dataset.state, sk: !!sk && ss.display !== "none" && ss.visibility !== "hidden" && sk.getBoundingClientRect().width > 0,
    video: !!f && fs.visibility !== "hidden" && fs.display !== "none", bg: bs ? bs.backgroundColor : null,
    ratio: r.height / r.width, src: !!f?.getAttribute("src"), lazy: f?.getAttribute("loading"), dataSrc: f?.getAttribute("data-src"),
    spin: !!v.querySelector('[class*="spin" i], [class*="loader" i], [class*="throbber" i], [role="progressbar"]') };
}));
const rects = page => page.$$eval("#rot.docked .duo .vid", es => es.map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom, r: r.right }; }));
/* Shorts: at least 52px (YouTube's 48px rail + 4) of the player past each side. -> the narrowest Short tile */
const railCropped = async page => {
  const shorts = await page.$$eval("#rot.docked .duo .vid.short", vs => vs.map(v => {
    const tr = v.getBoundingClientRect(), fr = v.querySelector("iframe:not(.back)").getBoundingClientRect();
    return { tw: tr.width, left: tr.left - fr.left, right: fr.right - tr.right };
  }));
  assert.ok(shorts.length >= 1, "the fixture has Short tiles");
  for (const [i, s] of shorts.entries()) {
    assert.ok(s.left >= 51.5 && s.right >= 51.5, `Short ${i} iframe passes the tile by ${s.left.toFixed(2)}px / ${s.right.toFixed(2)}px; need at least 52px`);
  }
  return Math.min(...shorts.map(s => s.tw));
};
const visiblePlaying = page => page.evaluate(() => {
  const hits = [];
  for (const v of document.querySelectorAll("#rot .vid")) {
    const tr = v.getBoundingClientRect(), w = document.createTreeWalker(v, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode, text = (n.nodeValue || "").trim(), el = n.parentElement;
      if (!el || !/^playing$/i.test(text)) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) continue;
      if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      const r = rg.getBoundingClientRect();
      if (!r.width || !r.height || r.right <= tr.left || r.left >= tr.right || r.bottom <= tr.top || r.top >= tr.bottom) continue;
      hits.push({ tile: v.className, tag: el.tagName, cls: String(el.className), text });
    }
  }
  return hits;
});
const play = page => page.evaluate(() => document.querySelectorAll("#rot iframe").forEach(f => { try { f.contentWindow.postMessage(JSON.stringify({ event: "test-play" }), "https://www.youtube-nocookie.com"); } catch { /* 404 frame */ } }));
const post = (page, id, event) => page.evaluate(({ id, event }) => [...document.querySelectorAll("#rot iframe:not(.back)")].find(f => f.src.includes(id)).contentWindow.postMessage(JSON.stringify({ event }), "https://www.youtube-nocookie.com"), { id, event });
const state1 = (page, n) => page.waitForFunction(n => (window.__state1 || 0) >= n, n, { timeout: 8000 });
const reveal = async (page, n) => { await play(page); await state1(page, n); await page.clock.runFor(4400); };
const until = async (get, what, tries = 80) => { for (let i = 0; i < tries; i++) { if (get()) return; await new Promise(r => setTimeout(r, 50)); } throw new Error("never came: " + what); };
const luminance = c => { const m = (c || "").match(/\d+(?:\.\d+)?/g); return m && m.length >= 3 ? (0.2126 * +m[0] + 0.7152 * +m[1] + 0.0722 * +m[2]) / 255 : null; };

try {
  await step("throttled mount: only the 8 real tiles are live (8 iframes), portrait 9:16, splash auto-skeleton blocks; no spinner, no near-black/white skeleton, no hole", async () => {
    const { c, page } = await open(cats);
    const st = await tiles(page);
    assert.equal(st.length, 8, "8 docked tiles");
    assert.equal(await page.$$eval("#rot iframe", fs => fs.length), 8, "only the 8 real tiles are live at mount");
    for (const [i, t] of st.entries()) {
      assert.equal(t.state, "skeleton", `tile ${i} starts skeleton`);
      assert.ok(t.sk, `tile ${i} skeleton is visible`);
      assert.equal(t.video, false, `tile ${i} video is hidden while skeleton`);
      const L = luminance(t.bg);
      assert.ok(L !== null && L > 0.05 && L < 0.95, `tile ${i} skeleton is not near black/white: ${t.bg} (L ${L})`);
      assert.ok(t.ratio > 1.55 && t.ratio < 2.7, `tile ${i} is portrait ~9:16: ${t.ratio.toFixed(3)}`); // Tony Dec 2: 4-col bricks 94x228 (2.4:1)
      assert.ok(t.src && !t.dataSrc && (!t.lazy || t.lazy === "eager"), `tile ${i} is preloaded at mount: src=${t.src} lazy=${t.lazy} data-src=${t.dataSrc}`);
      assert.equal(t.spin, false, `tile ${i} has no spinner`);
    }
    const duo = await page.$eval("#rot.docked .duo", e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; });
    const vs = await rects(page);
    const hit = (x, y) => vs.filter(v => x >= v.x - 4.5 && x <= v.r + 4.5 && y >= v.y - 4.5 && y <= v.b + 4.5).length;
    for (let y = duo.y + 2; y < duo.b; y += 4) for (let x = duo.x + 2; x < duo.r; x += 4) assert.ok(hit(x, y) >= 1, `a hole in the bento at ${Math.round(x)},${Math.round(y)}`);
    await railCropped(page);
    await c.close();
  });

  await step("980 touch: every Short tile crops YouTube's 48px action rail", async () => {
    const { c, page } = await open(cats, new Set(), new Set(), false, { viewport: { width: 980, height: 1400 }, hasTouch: true, isMobile: true });
    const narrow = await railCropped(page);
    assert.ok(narrow < 93, `no Short tile narrow enough to test the 52px floor (56% of 93px is 52px): ${narrow}px`);
    await c.close();
  });

  await step("after each tile's own player plays: every tile is the video, the skeleton is gone, and the XOR holds on every tile", async () => {
    const { c, page, playing } = await open(cats);
    assert.ok((await tiles(page)).every(t => t.state === "skeleton"), "all skeleton before play");
    await play(page);
    await state1(page, 8);
    await page.clock.runFor(4000);
    assert.ok((await tiles(page)).every(t => t.state === "skeleton"), "before 4.35 s the first reveal is still skeleton (measured hold, TQ-F9EA74)");
    await page.clock.runFor(400);
    await page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo .vid")].every(v => v.dataset.state === "video"), null, { timeout: 12000 });
    await until(() => new Set(playing).size === 8, "all 8 players reported playing");
    assert.equal(await page.$$eval("#rot iframe", fs => fs.length), 8, "still exactly the 8 players: the wrap adds no copies (option 1)");
    assert.equal(await page.$$eval("#rot .vid .now", es => es.length), 0, "background videos carry no Playing chip (TQ-A44A24)");
    assert.deepEqual(await visiblePlaying(page), [], "no visible Playing text is seen in any tile, whatever its class name");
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

  await step("a 404 tile is skeleton, then its same-category replacement plays", async () => {
    const cats3 = [["A", [v("aaaaaaaaaa1"), v("aaaaaaaaaa2", 1)]], ["B", [v("bbbbbbbbbb1"), v("bbbbbbbbbb2")]], ["C", [v("cccccccccc1"), v("cccccccccc2")]]];
    const { c, page, playing, seen } = await open(cats3, new Set([0]));
    const aIds = cats3[0][1].map(x => x[0]), aSeen = seen.filter(id => aIds.includes(id));
    const deadId = aSeen[0], spare = aIds.find(id => id !== deadId);
    await page.waitForFunction(d => [...document.querySelectorAll("#rot iframe")].every(f => !f.src.includes("/embed/" + d)), deadId, { timeout: 8000 });
    await until(() => seen.includes(spare), "the replacement was requested");
    const mid = await page.$$eval("#rot .vid", (vs, s) => { const v = vs.find(v => v.querySelector("iframe").src.includes("/embed/" + s)); return v && { state: v.dataset.state, video: getComputedStyle(v.querySelector("iframe")).visibility !== "hidden", sk: getComputedStyle(v.querySelector(".sk")).display !== "none" }; }, spare);
    assert.deepEqual(mid, { state: "skeleton", video: false, sk: true }, "the tile is skeleton while the replacement loads");
    await reveal(page, 3);
    await page.waitForFunction(s => [...document.querySelectorAll("#rot .vid")].some(v => v.querySelector("iframe").src.includes("/embed/" + s) && v.dataset.state === "video"), spare, { timeout: 12000 });
    await until(() => new Set(playing).size === 3, "all 3 players reported playing");
    const fin = await page.$$eval("#rot .vid", (vs, s) => { const v = vs.find(v => v.querySelector("iframe").src.includes("/embed/" + s)); return v && { state: v.dataset.state, video: getComputedStyle(v.querySelector("iframe")).visibility !== "hidden", sk: getComputedStyle(v.querySelector(".sk")).display !== "none" }; }, spare);
    assert.deepEqual(fin, { state: "video", video: true, sk: false }, "the replacement plays as the video");
    assert.equal([...new Set(seen)].filter(id => id === deadId).length, 1, `the 404 id was requested once: ${[...new Set(seen)]}`);
    const bIds = cats3[1][1].map(x => x[0]), bId = bIds.find(id => seen.includes(id)), b2 = bIds.find(id => id !== bId);
    await post(page, bId, "test-error");
    await until(() => seen.includes(b2), "B swapped to its spare");
    await post(page, b2, "test-play"); await state1(page, 4); await page.clock.runFor(4000);
    assert.equal(await page.$$eval("#rot .vid", (vs, id) => vs.find(v => v.querySelector("iframe").src.includes(id))?.dataset.state, b2), "skeleton", "a swapped tile holds again for its new video");
    await page.clock.runFor(400);
    assert.equal(await page.$$eval("#rot .vid", (vs, id) => vs.find(v => v.querySelector("iframe").src.includes(id))?.dataset.state, b2), "video", "the swapped tile shows after the hold");
    await c.close();
  });

  await step("a category with no spare stays skeleton", async () => {
    const { c, page, playing, seen, told } = await open(cats, new Set([0]));
    const deadId = cats[0][1][0][0];
    await until(() => told.includes(deadId), "the dead tile reported onError");
    const d = await page.$$eval("#rot .vid", (vs, d) => { const v = vs.find(v => v.querySelector("iframe").src.includes("/embed/" + d)); return v && { state: v.dataset.state, video: getComputedStyle(v.querySelector("iframe")).visibility !== "hidden", sk: getComputedStyle(v.querySelector(".sk")).display !== "none" }; }, deadId);
    assert.deepEqual(d, { state: "skeleton", video: false, sk: true }, "the no-spare tile stays skeleton");
    assert.equal(new Set(seen).size, 8, `only the 8 initial embeds: ${[...new Set(seen)]}`);
    await reveal(page, 7);
    await page.waitForFunction(n => [...document.querySelectorAll("#rot.docked .duo .vid")].filter(v => v.dataset.state === "video").length === n, 7, { timeout: 12000 });
    await until(() => new Set(playing).size === 7, "the 7 good players reported playing");
    const after = await page.$$eval("#rot .vid", (vs, d) => { const v = vs.find(v => v.querySelector("iframe").src.includes("/embed/" + d)); return v && { state: v.dataset.state, video: getComputedStyle(v.querySelector("iframe")).visibility !== "hidden", sk: getComputedStyle(v.querySelector(".sk")).display !== "none" }; }, deadId);
    assert.deepEqual(after, { state: "skeleton", video: false, sk: true }, "the no-spare tile stays skeleton while the other 7 play");
    await c.close();
  });

  await step("buffering after play returns the tile to the skeleton until its player reports playing again", async () => {
    const { c, page, playing } = await open(cats);
    await reveal(page, 8);
    await page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo .vid")].every(v => v.dataset.state === "video"), null, { timeout: 12000 });
    await until(() => new Set(playing).size === 8, "all 8 players reported playing");
    await page.evaluate(() => document.querySelectorAll("#rot iframe").forEach(f => { try { f.contentWindow.postMessage(JSON.stringify({ event: "test-buffer" }), "https://www.youtube-nocookie.com"); } catch { /* */ } }));
    await page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo .vid")].every(v => v.dataset.state === "skeleton"), null, { timeout: 12000 });
    for (const [i, t] of (await tiles(page)).entries()) { assert.equal(t.state, "skeleton", `tile ${i} buffers skeleton`); assert.ok(t.sk && !t.video, `tile ${i} skeleton visible, video hidden`); }
    await play(page);
    await state1(page, 16); await page.clock.runFor(4000);
    assert.ok((await tiles(page)).every(t => t.state === "skeleton"), "playing again after buffering holds past YouTube's sign (filmed Dec 26: states 3, 1 draw it too)");
    await page.clock.runFor(400);
    await page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo .vid")].every(v => v.dataset.state === "video"), null, { timeout: 12000 });
    for (const [i, t] of (await tiles(page)).entries()) { assert.equal(t.state, "video", `tile ${i} plays again`); assert.ok(!t.sk && t.video, `tile ${i} video visible, skeleton gone`); }
    await c.close();
  });

  await step("buffering just after a tab return keeps the loaded frame, no wireframe flash (TQ-FF9DBF); past the grace it skeletons again", async () => {
    const { c, page } = await open(cats);
    await reveal(page, 8);
    await page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo .vid")].every(v => v.dataset.state === "video"), null, { timeout: 12000 });
    const buffer = () => page.evaluate(() => document.querySelectorAll("#rot iframe").forEach(f => { try { f.contentWindow.postMessage(JSON.stringify({ event: "test-buffer" }), "https://www.youtube-nocookie.com"); } catch { /* */ } }));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));   // tab back: starts the 1.5s grace
    await buffer();
    await page.waitForTimeout(300);
    assert.ok((await tiles(page)).every(t => t.state === "video"), "inside the grace the tiles keep their frame, no skeleton");
    await page.waitForTimeout(1700);   // grace spent
    await buffer();
    await page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo .vid")].every(v => v.dataset.state === "skeleton"), null, { timeout: 12000 });
    await play(page);
    await state1(page, 16); await page.clock.runFor(4000);
    assert.ok((await tiles(page)).every(t => t.state === "skeleton"), "playing again after buffering holds past YouTube's sign (filmed Dec 26: states 3, 1 draw it too)");
    await page.clock.runFor(400);
    await page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo .vid")].every(v => v.dataset.state === "video"), null, { timeout: 12000 });
    await c.close();
  });

  await step("initialDelivery with playerState 1 shows the video without waiting for onStateChange", async () => {
    const { c, page } = await open([["A", [v("aaaaaaaaaa1")]]], new Set(), new Set([0]));
    await state1(page, 1);
    await page.clock.runFor(4400);
    await page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo .vid")].every(v => v.dataset.state === "video"), null, { timeout: 12000 });
    const st = await tiles(page);
    assert.equal(st.length, 1, "one tile");
    assert.equal(st[0].state, "video", "initialDelivery playerState 1 is playing");
    assert.ok(!st[0].sk && st[0].video, "video visible, skeleton gone");
    await c.close();
  });

  /* TQ-E4DA19: a Short of 30 s with 8 s left gets a hidden second player (`back`) in its tile */
  const count = page => page.$$eval("#rot iframe", fs => fs.length);
  const withBack = async (ids, pic) => {
    const o = await open([["A", ids.map(id => v(id, 1))]], new Set(), new Set(), false, undefined, pic);
    await reveal(o.page, 1);
    await o.page.evaluate(() => document.querySelector("#rot iframe").contentWindow.postMessage(JSON.stringify({ event: "test-time", currentTime: 22, duration: 30 }), "https://www.youtube-nocookie.com"));
    await o.page.waitForSelector("#rot iframe.back", { state: "attached", timeout: 5000 });
    await until(() => o.log.includes("heard 0"), "the back player answered");
    return o;
  };
  const toBack = (page, event) => page.evaluate(event => document.querySelector("#rot iframe.back").contentWindow.postMessage(JSON.stringify({ event }), "https://www.youtube-nocookie.com"), event);

  const to = (page, sel, msg) => page.evaluate(([sel, msg]) => document.querySelector(sel).contentWindow.postMessage(JSON.stringify(msg), "https://www.youtube-nocookie.com"), [sel, msg]);
  const FRONT = "#rot iframe:not(.back)", BACK = "#rot iframe.back";
  /* a 30 s Short with its first takeover done: window.__first = the player that was in front, window.__second = the one that is now */
  const taken = async (pic) => {
    const o = await withBack(["aaaaaaaaaa1"], pic);
    await o.page.evaluate(() => { const v = document.querySelector("#rot .vid"); window.__first = v.querySelector("iframe:not(.back)"); window.__second = v.querySelector("iframe.back"); window.__states = []; new MutationObserver(() => window.__states.push(v.dataset.state)).observe(v, { attributes: true, attributeFilter: ["data-state"] }); });
    await toBack(o.page, "test-play");
    await until(() => o.log.includes("rate0.25 0"), "the back player runs at 0.25x");
    await o.page.clock.runFor(4400);
    assert.equal(await o.page.evaluate(() => window.__first.className), "", "clean, but the front has not reached the end");
    await o.page.clock.runFor(4000);
    return o;
  };
  const roles = page => page.$eval("#rot .vid", v => { const f = v.querySelector("iframe:not(.back)"), old = f === window.__first ? window.__second : window.__first; return { n: v.querySelectorAll("iframe").length, front: f === window.__first ? "first" : f === window.__second ? "second" : "other", shown: getComputedStyle(f).visibility, old: old.isConnected ? [old.className, getComputedStyle(old).visibility, old.inert] : null, state: v.dataset.state, skeleton: window.__states.includes("skeleton") }; });

  await step("the two players of a restarting Short take turns: no skeleton, the old one is kept, paused and sought back", async () => {
    const { c, page, log } = await taken();
    assert.deepEqual(await roles(page), { n: 2, front: "second", shown: "visible", old: ["back", "hidden", true], state: "video", skeleton: false });
    await until(() => log.includes("rate1 0") && log.some(x => x.startsWith("seek0")), "the new front runs at 1x, the old one is sought to 0");
    await to(page, FRONT, { event: "test-time", currentTime: 22, duration: 30 });
    const n = await page.evaluate(() => window.__state1);
    await page.clock.runFor(2000);
    await state1(page, n + 1);   // the parked player was told to play, and did
    await page.clock.runFor(4400);
    await page.clock.runFor(2000);
    assert.deepEqual(await roles(page), { n: 2, front: "first", shown: "visible", old: ["back", "hidden", true], state: "video", skeleton: false });
    await c.close();
  });

  await step("a parked player that says playing late never shows", async () => {
    const { c, page } = await taken();
    await to(page, BACK, { event: "test-stale" });
    await to(page, BACK, { event: "test-play" });
    await page.clock.runFor(4400);
    await to(page, FRONT, { event: "test-loop" });
    await page.waitForFunction(() => document.querySelector("#rot .vid").dataset.state === "skeleton", null, { timeout: 5000 });
    assert.equal((await roles(page)).front, "second", "the front stays the front: the parked one was never clean");
    await c.close();
  });

  for (const [dur, spares] of [[4.7, 2], [4, 3], [3, 3]]) await step(`a ${dur} s clip gets ${spares} spare players`, async () => {
    const { c, page } = await open([["A", [v("aaaaaaaaaa1", 1)]]]);
    await reveal(page, 1);
    await to(page, FRONT, { event: "test-time", currentTime: 0.5, duration: dur });
    await page.waitForSelector(BACK, { state: "attached", timeout: 5000 });
    await page.clock.runFor(500);
    assert.equal(await page.$$eval(BACK, fs => fs.length), spares);
    await c.close();
  });

  await step("a 3 s clip loops before its first spare is clean: the spare takes over at the next loop", async () => {
    const { c, page, log } = await open([["A", [v("aaaaaaaaaa1", 1)]]]);
    await reveal(page, 1);
    await to(page, FRONT, { event: "test-time", currentTime: 0.5, duration: 3 });
    await page.waitForSelector(BACK, { state: "attached", timeout: 5000 });
    await until(() => log.filter(x => x.startsWith("heard")).length === 4, "the three spares answered");
    await page.evaluate(() => { window.__second = document.querySelector("#rot iframe.back"); });
    await to(page, BACK, { event: "test-play" });
    await until(() => log.includes("rate0.25 0"), "the first spare runs at 0.25x");
    await page.clock.runFor(2400);
    await to(page, FRONT, { event: "test-loop" });
    await to(page, FRONT, { event: "test-time", currentTime: 0, duration: 3 });
    await page.clock.runFor(3100);
    assert.deepEqual(await page.$eval("#rot .vid", v => [v.querySelector("iframe:not(.back)") === window.__second, v.dataset.state, v.querySelectorAll("iframe.back").length]), [true, "video", 3]);
    await c.close();
  });

  await step("a chosen part: a front that passed B before a spare was clean is still taken over, late", async () => {
    const { c, page, log } = await open([["A", [["aaaaaaaaaa1", "v", 0, 43, 48]]]]);
    await reveal(page, 1);
    await page.evaluate(() => { window.__first = document.querySelector("#rot iframe"); });
    await to(page, FRONT, { event: "test-time", currentTime: 47, duration: 213 });
    await page.waitForSelector(BACK, { state: "attached", timeout: 5000 });
    await until(() => log.filter(x => x.startsWith("heard")).length === 3, "both spares answered");
    await page.clock.runFor(3000);   // the front is 2 s past B
    const n = await page.evaluate(() => window.__state1);
    await page.evaluate(() => document.querySelectorAll("#rot iframe.back").forEach(f => f.contentWindow.postMessage(JSON.stringify({ event: "test-play" }), "https://www.youtube-nocookie.com")));
    await state1(page, n + 2);
    await page.clock.runFor(4600);
    assert.equal(await page.evaluate(() => document.querySelector("#rot iframe:not(.back)") !== window.__first), true, "a spare is in front");
    await c.close();
  });

  await step("a 2 s clip is rejected without a word; with no spare video left it stays covered and paused", async () => {
    const ids = ["aaaaaaaaaa1", "aaaaaaaaaa2"];
    const { c, page, seen, paused, log } = await open([["A", ids.map(id => v(id, 1))]]);
    await reveal(page, 1);
    const first = seen[0], other = ids.find(id => id !== first), words = await page.evaluate(() => document.body.innerText);
    await to(page, FRONT, { event: "test-time", currentTime: 0.5, duration: 2 });
    await page.waitForFunction(id => document.querySelector("#rot iframe").src.includes(id), other, { timeout: 5000 });
    await until(() => seen.includes(other), "the next video was requested");
    assert.equal(await page.evaluate(() => document.body.innerText), words, "no message");
    await until(() => log.filter(x => x.startsWith("heard")).length === 2, "the next player answered");
    await to(page, FRONT, { event: "test-time", currentTime: 0.5, duration: 2 });
    await until(() => paused.includes(other), "nothing left: the front is paused");
    await page.clock.runFor(5000);
    assert.deepEqual([(await tiles(page))[0].state, await count(page), new Set(seen).size], ["skeleton", 1, 2]);
    await c.close();
  });

  await step("a second player that reports error 150 is removed; the front keeps playing its own video", async () => {
    const { c, page, seen } = await withBack(["aaaaaaaaaa1", "aaaaaaaaaa2"]);
    const front = await page.$eval("#rot iframe:not(.back)", f => f.src);
    await toBack(page, "test-error");
    await page.waitForFunction(() => document.querySelectorAll("#rot iframe").length === 1, null, { timeout: 5000 });
    await page.clock.runFor(500);
    assert.deepEqual(await page.$$eval("#rot iframe", fs => fs.map(f => f.src)), [front], "one player, the same src, no retry in this loop");
    assert.equal((await tiles(page))[0].state, "video");
    assert.equal(new Set(seen).size, 1, `no new video id requested: ${[...new Set(seen)]}`);
    await c.close();
  });

  await step("a fold removes the second player at once; the front pauses after 10 s as before", async () => {
    const { c, page, paused } = await withBack(["aaaaaaaaaa1"]);
    assert.equal(await page.evaluate(() => { window.stemBrainrot.fold(); return document.querySelectorAll("#rot iframe").length; }), 1, "gone with the fold itself");
    assert.equal(paused.length, 0, "the front is not paused yet");
    await page.clock.runFor(10100);
    await until(() => paused.length === 1, "the front paused");
    await c.close();
  });

  await step("fold in the first hold keeps skeleton and restarts the hold", async () => {
    const { c, page, paused } = await open([["A", [v("aaaaaaaaaa1"), v("aaaaaaaaaa2")]]]);
    await play(page); await state1(page, 1); await page.clock.runFor(1000);
    assert.ok((await tiles(page)).every(t => t.state === "skeleton"), "1 s into the first hold still skeleton");
    await page.evaluate(() => window.stemBrainrot.fold());
    await page.clock.runFor(10100);   // a fold pauses after the 10 s keep
    await until(() => paused.length === 1, "paused in the first hold");
    assert.ok((await tiles(page)).every(t => t.state === "skeleton"), "after the late pause (out of sight) the tile holds again");
    await page.click("#rot .rot-link"); await state1(page, 2); await page.clock.runFor(4000);
    assert.ok((await tiles(page)).every(t => t.state === "skeleton"), "hold restarts from the next state 1");
    await page.clock.runFor(400); assert.ok((await tiles(page)).every(t => t.state === "video"), "video after the restarted hold");
    await c.close();
  });

  await step("folding the dock pauses every player; the Show link plays them again", async () => {
    const { c, page, playing, paused, played } = await open(cats);
    await reveal(page, 8);
    await page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo .vid")].every(v => v.dataset.state === "video"), null, { timeout: 12000 });
    await until(() => new Set(playing).size === 8, "all 8 players reported playing");
    await page.evaluate(() => window.stemBrainrot.fold());
    await page.clock.runFor(10100);   // a fold pauses after the 10 s keep
    await until(() => new Set(paused).size === 8, "all 8 primary players paused");
    await page.click("#rot .rot-link");
    await until(() => new Set(played).size === 8, "all 8 primary players played again");
    await c.close();
  });
  await step("every new start hides YouTube's sign again: the video's own loop, and a long hide + show; a short hide + show has no new start", async () => {
    const { c, page, paused, played } = await open([["A", [v("aaaaaaaaaa1")]]]);
    const state = async () => (await tiles(page))[0].state;
    await reveal(page, 1);
    assert.equal(await state(), "video", "first show");
    await post(page, "aaaaaaaaaa1", "test-loop"); await state1(page, 2);
    assert.equal(await state(), "skeleton", "the loop covers the tile at once");
    await page.clock.runFor(4000);
    assert.equal(await state(), "skeleton", "the loop holds past the sign (3.9-4.0 s)");
    await page.clock.runFor(400);
    assert.equal(await state(), "video", "after the loop's hold");
    await page.evaluate(() => window.stemBrainrot.fold());
    await page.clock.runFor(5000);
    await page.click("#rot .rot-link");
    assert.equal(await state(), "video", "a short hide + show: no wait");
    await page.clock.runFor(11000);
    assert.equal(paused.length + played.length, 0, "a short hide + show never stops the player");
    await page.evaluate(() => window.stemBrainrot.fold());
    await page.clock.runFor(10100);
    await until(() => paused.length === 1, "a long hide pauses");
    await page.evaluate(() => { document.querySelector("#rot .rot-link").click(); window.stemBrainrot.sync(); });
    await state1(page, 3);
    assert.equal(played.length, 1, "a long hide + show: one playVideo, though playAll ran twice");
    await page.clock.runFor(4000);
    assert.equal(await state(), "skeleton", "a long hide + show holds past the sign");
    await page.clock.runFor(400);
    assert.equal(await state(), "video", "after the long hide's hold");
    await c.close();
  });
  await step("a dock built parked (never on screen) pauses its player at once", async () => {
    const { c, page, paused, played } = await open([["A", [v("aaaaaaaaaa1")]]], new Set(), new Set(), true);
    await until(() => paused.length === 1, "paused right after the first message, no 10 s keep");
    assert.equal(played.length, 0, "never told to play");
    await page.evaluate(() => { window.__show = true; window.stemBrainrot.sync(); });
    await until(() => played.length === 1, "the first show plays it", 160);
    await c.close();
  });

  await step("a player the browser paused while the tab was away gets one playVideo, on tab return or on Show", async () => {
    const { c, page, playing, told, played } = await open([["A", [v("aaaaaaaaaa1")]], ["B", [v("bbbbbbbbbb1")]]]);
    await reveal(page, 2);
    const tab = hidden => page.evaluate(h => { Object.defineProperty(document, "hidden", { configurable: true, get: () => h }); document.dispatchEvent(new Event("visibilitychange")); }, hidden);
    await tab(true);
    await post(page, "aaaaaaaaaa1", "test-pause");
    await page.waitForFunction(() => document.querySelector('#rot iframe[src*="aaaaaaaaaa1"]').parentElement.dataset.state === "skeleton", null, { timeout: 8000 });
    await tab(false);
    await until(() => played.length === 1, "one playVideo");
    await state1(page, 3); await page.clock.runFor(4350);
    assert.equal(await page.$eval('#rot iframe[src*="aaaaaaaaaa1"]', f => f.parentElement.dataset.state), "video", "the video is back after the hold");
    await tab(true); await tab(false);
    const n = playing.length;   // a command of that return would reach a player before this later message does
    await play(page); await until(() => playing.length === n + 2, "both players answered");
    assert.deepEqual(played, ["aaaaaaaaaa1"], "a player that never stopped, or runs again, gets no command");
    // folded, paused by the browser while away: nothing on tab return, one playVideo on Show
    const ping = async () => { const t = told.length; await post(page, "aaaaaaaaaa1", "test-ping"); await until(() => told.length === t + 1, "ping answered"); };
    await page.evaluate(() => window.stemBrainrot.fold());
    await tab(true);
    await post(page, "aaaaaaaaaa1", "test-pause");
    await page.waitForFunction(() => document.querySelector('#rot iframe[src*="aaaaaaaaaa1"]').parentElement.dataset.state === "skeleton", null, { timeout: 8000 });
    await tab(false); await ping();
    assert.equal(played.length, 1, "folded: no command on tab return");
    const seen = await page.evaluate(() => window.__state1);
    await page.evaluate(() => { document.querySelector("#rot .rot-link").click(); window.stemBrainrot.sync(); window.stemBrainrot.sync(); });   // playAll 3 times before the player answers
    await until(() => played.length === 2, "one playVideo on Show"); await ping();
    assert.deepEqual(played, ["aaaaaaaaaa1", "aaaaaaaaaa1"], "exactly one more; the player that never stopped gets none");
    await state1(page, seen + 1); await page.clock.runFor(4350);
    assert.equal(await page.$eval('#rot iframe[src*="aaaaaaaaaa1"]', f => f.parentElement.dataset.state), "video", "the picture is back after the hold");
    await c.close();
  });
  /* TQ-E86F20: the video's own first frame covers the blue block. Stub pictures: a Short's 270x480, a long video's 480x268, and the
     ytimg 404, which still has a 120x90 body. */
  const svg = (w, h) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#c60"/></svg>`;
  const send = (r, w, h, status = 200) => r.fulfill({ status, contentType: "image/svg+xml", body: svg(w, h) });
  const pics = page => page.$$eval("#rot.docked .duo .vid", vs => vs.map(v => {
    const sk = v.querySelector(".sk"), p = sk.querySelector("img"), f = v.querySelector("iframe:not(.back)");
    const box = e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
    return { src: p?.getAttribute("src") || "", ok: !!p?.classList.contains("ok"), seen: !!p && p.getClientRects().length > 0 && getComputedStyle(p).visibility === "visible",
      img: p && box(p), frame: box(f), anim: getComputedStyle(sk).animationName, sk: getComputedStyle(sk).display !== "none", short: v.classList.contains("short") };
  }));

  await step("first frame: each covered tile shows its own video's picture where the player's picture will be, with no fade-in; gone once the video shows", async () => {
    const asked = [], isShort = id => cats[catOf(cats, id)][1][0][2];
    const { c, page } = await open(cats, new Set(), new Set(), false, undefined, (r, id, path) => { asked.push(path); return isShort(id) ? send(r, 270, 480) : send(r, 480, 268); });
    await page.waitForFunction(() => document.querySelectorAll("#rot .vid .sk img.ok").length === 8, null, { timeout: 8000 });
    const st = await pics(page);
    assert.ok(st.some(t => t.short) && st.some(t => !t.short), "Short and long tiles");
    for (const [i, t] of st.entries()) {
      assert.match(t.src, /^https:\/\/i\.ytimg\.com\/vi\/[a-h]{10}1\/frame0\.jpg$/, `tile ${i} picture url`);
      assert.ok(t.sk && t.seen, `tile ${i} picture is visible on the cover`);
      assert.ok(t.img.every((n, k) => Math.abs(n - t.frame[k]) <= 1), `tile ${i} img box ${t.img.map(Math.round)} = iframe box ${t.frame.map(Math.round)}`);
      assert.equal(t.anim, "none", `tile ${i} cover does not fade in`);
    }
    assert.equal(new Set(st.map(t => t.src)).size, 8, "each tile its own picture");
    assert.equal(asked.length, 8, "one request per tile");
    await reveal(page, 8);
    await page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo .vid .sk")].every(s => getComputedStyle(s).display === "none"), null, { timeout: 8000 });
    await c.close();
  });

  await step("first frame: a 404's grey 120x90 body stays hidden (blue block); the black video asks for its thumbnail; a swapped tile hides the old picture until the new one loads", async () => {
    const BLACK = "mA5ShB4EmCo", deadPic = "bbbbbbbbbb1", asked = [], paths = [];
    const mine = cats.map(([n, vs], i) => [n, i === 0 ? [vs[0], v("aaaaaaaaaa2")] : i === 2 ? [v(BLACK)] : vs]);
    let first = "", held = null;
    const { c, page, seen } = await open(mine, new Set(), new Set(), false, undefined, (r, id, path) => {
      asked.push(id);
      if (id === BLACK) paths.push(path);
      if (id === deadPic) return send(r, 120, 90, 404);
      if (catOf(mine, id) === 0) { if (!first) first = id; else if (id !== first) { held = r; return; } }
      return id === BLACK ? send(r, 1280, 720) : send(r, 270, 480);
    });
    await page.waitForFunction(() => document.querySelectorAll("#rot .vid .sk img.ok").length === 7, null, { timeout: 8000 });
    await until(() => asked.includes(deadPic), "the dead picture was asked for");
    let st = await pics(page);
    const tile = id => page.$$eval("#rot.docked .duo .vid iframe:not(.back)", (fs, id) => fs.findIndex(f => f.src.includes(id)), id);
    const dead = st[await tile(deadPic)], black = st[await tile(BLACK)];
    assert.ok(dead.sk && !dead.ok && !dead.seen, `${deadPic}: no picture on its cover, the block shows`);
    assert.ok(black.ok && black.seen, "the black video shows a picture");
    assert.deepEqual(paths, [`/vi/${BLACK}/maxresdefault.jpg`], "the black video's picture is its thumbnail");
    await reveal(page, 8);
    await post(page, first, "test-error");
    await until(() => held, "the new video's picture was asked for");
    const next = first.endsWith("1") ? "aaaaaaaaaa2" : "aaaaaaaaaa1";
    const at = async () => (await pics(page))[await page.$$eval("#rot.docked .duo .vid iframe:not(.back)", (fs, id) => fs.findIndex(f => f.src.includes(id)), next)];
    await until(() => seen.includes(next), "the new player loaded");
    let t = await at();
    assert.ok(t.src.includes(next) && t.sk && !t.ok && !t.seen, `before its load the new picture is hidden: ${JSON.stringify(t)}`);
    await send(held, 270, 480);
    await page.waitForFunction(() => document.querySelectorAll("#rot .vid .sk img.ok").length === 7, null, { timeout: 8000 });
    t = await at();
    assert.ok(t.seen, "then it shows");
    await c.close();
  });

  await step("first frame + turns: a take() and a back's error leave the tile's picture alone, and ask for nothing", async () => {
    const asked = [];
    const { c, page, told } = await taken((r, id) => { asked.push(id); return send(r, 270, 480); });
    const [t] = await pics(page);
    assert.ok(t.ok && t.src.includes("aaaaaaaaaa1"), `the picture stays after a take: ${JSON.stringify(t)}`);
    await to(page, BACK, { event: "test-error" });
    await to(page, BACK, { event: "test-ping" });
    await until(() => told.length === 1, "the back's error was delivered");
    assert.deepEqual([(await pics(page))[0].ok, (await pics(page))[0].src, asked.length], [true, t.src, 1]);
    await c.close();
  });

  await step("first frame + turns: a rejected clip's tile takes the next video's picture", async () => {
    const ids = ["aaaaaaaaaa1", "aaaaaaaaaa2"], asked = [];
    const { c, page, seen } = await open([["A", ids.map(id => v(id, 1))]], new Set(), new Set(), false, undefined, (r, id) => { asked.push(id); return send(r, 270, 480); });
    await reveal(page, 1);
    const other = ids.find(id => id !== seen[0]);
    await to(page, FRONT, { event: "test-time", currentTime: 0.5, duration: 2 });
    await page.waitForFunction(id => { const p = document.querySelector("#rot .sk img"); return p.src.includes(id) && p.classList.contains("ok"); }, other, { timeout: 5000 });
    assert.deepEqual(asked, [seen[0], other]);
    await c.close();
  });

  await step("first frame: under 900 px a swap asks i.ytimg.com for nothing", async () => {
    const ids = ["aaaaaaaaaa1", "aaaaaaaaaa2"], asked = [];
    const { c, page, seen } = await open([["A", ids.map(id => v(id, 1))]], new Set(), new Set(), false, undefined, (r, id) => { asked.push(id); return send(r, 270, 480); });
    await reveal(page, 1);
    const first = seen[0], other = ids.find(id => id !== first);
    await page.setViewportSize({ width: 800, height: 768 });
    await page.waitForFunction(() => document.querySelector("#rot").hidden, null, { timeout: 5000 });
    await post(page, first, "test-error");
    await until(() => seen.includes(other), "the next video was requested");
    assert.deepEqual(asked, [first]);
    await c.close();
  });

  await step("a spare player that never answers is dropped after 15 s and not made again for a minute; the tile stays as before", async () => {
    const { c, page } = await withBack(["aaaaaaaaaa1"]);
    await page.clock.runFor(13000);
    assert.equal(await page.$$eval(BACK, fs => fs.length), 1, "a slow one keeps its place");
    await page.clock.runFor(3000);
    await to(page, FRONT, { event: "test-time", currentTime: 22, duration: 30 });
    await page.clock.runFor(1000);
    assert.deepEqual([await page.$$eval(BACK, fs => fs.length), (await tiles(page))[0].state], [0, "video"]);
    await page.clock.runFor(60000);
    await to(page, FRONT, { event: "test-time", currentTime: 22, duration: 30 });
    await page.waitForSelector(BACK, { state: "attached", timeout: 5000 });
    await c.close();
  });

  await step("a spare whose request hangs is dropped after 15 s too", async () => {
    const { c, page } = await open([["A", [v("aaaaaaaaaa1", 1)]]]);
    await reveal(page, 1);
    await page.route(/\/embed\//, () => {});   // no answer, no load event
    await to(page, FRONT, { event: "test-time", currentTime: 22, duration: 30 });
    await page.waitForSelector(BACK, { state: "attached", timeout: 5000 });
    await page.clock.runFor(16000);
    assert.equal(await page.$$eval(BACK, fs => fs.length), 0);
    await c.close();
  });

  await step("a warmed spare that buffers for 5 s is kept", async () => {
    const { c, page, log } = await taken();
    await until(() => log.some(x => x.startsWith("seek0")), "the old front is parked");
    const n = await page.evaluate(() => window.__state1);
    await to(page, FRONT, { event: "test-time", currentTime: 22, duration: 30 });
    await page.clock.runFor(2000);
    await state1(page, n + 1);   // it was told to play, and did
    await page.evaluate(() => { window.__buf = 0; addEventListener("message", e => { if (String(e.data).includes('"info":3')) window.__buf++; }); });
    await to(page, BACK, { event: "test-buffer" });
    await page.waitForFunction(() => window.__buf === 1, null, { timeout: 5000 });
    await page.clock.runFor(5000);
    assert.equal(await page.evaluate(() => window.__first.isConnected && window.__first.className), "back", "the same spare still waits");
    await c.close();
  });

  await step("a parked player that never reports its pause is dropped once and not made again; the tile stays as before", async () => {
    const { c, page, log } = await open([["A", [v("aaaaaaaaaa1", 1)]]]);
    await reveal(page, 1);
    await to(page, FRONT, { event: "test-time", currentTime: 22, duration: 30 });
    await page.waitForSelector(BACK, { state: "attached", timeout: 5000 });
    await until(() => log.filter(x => x.startsWith("heard")).length === 2, "the back player answered");
    await to(page, BACK, { event: "test-deaf" });
    await to(page, BACK, { event: "test-play" });
    await until(() => log.some(x => x.startsWith("seek0")), "it is parked");
    await page.clock.runFor(2000);
    await until(() => log.includes("rate0.25 0"), "it is warmed");
    await page.clock.runFor(3500);
    await page.clock.runFor(500);
    assert.deepEqual([await page.$$eval(BACK, fs => fs.length), (await tiles(page))[0].state], [0, "video"]);
    await c.close();
  });

} finally { await b.close(); srv.kill(); }
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log("all ok");
