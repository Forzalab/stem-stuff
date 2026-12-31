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
import { freeze } from "./lib/clock.mjs";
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
let slot = 0, told = false;
const post = (event, info) => parent.postMessage(JSON.stringify({ event, info, id: slot, channel: "widget" }), origin);
addEventListener("message", e => {
  let m; try { m = JSON.parse(e.data); } catch { return; }
  if (Number.isInteger(m.id)) slot = m.id;
  if (m.event === "listening") post("initialDelivery", ${auto ? '{"playerState":1}' : 'id[0] === "u" ? {"playerState":-1} : {}'});   // id "u…": says it has not started
  if (${code} && !told && m.event === "command" && m.func === "addEventListener" && m.args[0] === "onError") { told = true; post("onError", ${code}); fetch("/__told/" + id); }
  if (!${code} && m.event === "test-play") { post("onStateChange", 1); fetch("/__playing/" + id); }
  if (m.event === "test-buffer") post("onStateChange", 3);
  if (m.event === "test-loop") for (const x of [-1, 3, 1]) post("onStateChange", x);   // the real player's own loop at the end of a video (filmed Dec 26)
  if (m.event === "test-error") post("onError", 150);
  if (m.event === "test-pause") post("onStateChange", 2);   // the browser's own pause, no command of ours
  if (m.event === "test-ping") fetch("/__told/" + id);   // answered after every command sent before it
  if (m.event === "command" && m.func === "pauseVideo") { if (!${code}) post("onStateChange", 2); fetch("/__paused/" + id); }
  if (m.event === "command" && m.func === "playVideo") { if (!${code}) post("onStateChange", 1); fetch("/__played/" + id); }
});
</script></body>`;

const YT = "https://www.youtube-nocookie.com";
const v = (id, short = 0) => [id, `Video ${id}`, short];
const catOf = (cats, id) => cats.findIndex(([, vs]) => vs.some(x => x[0] === id));
const cats = "abcdefgh".split("").map((x, i) => [x.toUpperCase(), [v(x.repeat(10) + "1", i % 2)]]);

/* one desktop page on the sugar question; cats = the fixture CATS, deadCats = category indexes whose FIRST requested video is served as
   a 404 stub that reports onError. -> { c, page, playing, seen } */
async function open(cats, deadCats = new Set(), autoCats = new Set(), parked = false, view = { viewport: { width: 1366, height: 768 } }, picture = "abort") {
  const c = await b.newContext({ ...view, serviceWorkers: "block", reducedMotion: "reduce" });
  const playing = [], seen = [], told = [], paused = [], played = [], deadIds = new Set();
  await c.route(/\/brainrot\.js(\?|$)/, async r => {
    const res = await r.fetch(), js = await res.text();
    const body = js.replace(/(\/\* list:start[^\n]*\n).*?(\n *\/\/ list:end)/s, (_, a, z) => `${a}  const CATS = ${JSON.stringify(cats)};${z}`);
    assert.notEqual(body, js, "the fixture CATS went in");
    await r.fulfill({ response: res, body });
  });
  await c.route(/youtube|ytimg|googlevideo/, async r => {
    const u = new URL(r.request().url());
    if (u.origin === "https://i.ytimg.com" && /\/hq720\.jpg$/.test(u.pathname)) { if (picture === "abort") return r.abort(); const w = picture === "120" ? 120 : 640, h = Math.round(w * 9 / 16); return r.fulfill({ status: picture === "120" ? 404 : 200, contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#345"/></svg>` }); }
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
  return { c, page, playing, seen, told, paused, played };
}
const tiles = page => page.$$eval("#rot.docked .duo .vid", vs => vs.map(v => {
  const sk = v.querySelector(".sk"), f = v.querySelector("iframe"), r = v.getBoundingClientRect();
  const ss = sk && getComputedStyle(sk), fs = f && getComputedStyle(f);
  const block = sk && sk.querySelector(".auto-skeleton__block--media"), bs = block && getComputedStyle(block);
  const st = v.querySelector(".still"), si = st && st.querySelector("img"), sts = st && getComputedStyle(st);
  return { state: v.dataset.state, sk: !!sk && ss.display !== "none" && ss.visibility !== "hidden" && sk.getBoundingClientRect().width > 0,
    still: !!st && !st.hidden && sts.display !== "none" && +sts.opacity > 0 && !!si && si.naturalWidth > 120,
    video: !!f && fs.visibility !== "hidden" && fs.display !== "none", bg: bs ? bs.backgroundColor : null,
    ratio: r.height / r.width, src: !!f?.getAttribute("src"), lazy: f?.getAttribute("loading"), dataSrc: f?.getAttribute("data-src"),
    spin: !!v.querySelector('[class*="spin" i], [class*="loader" i], [class*="throbber" i], [role="progressbar"]') };
}));
const rects = page => page.$$eval("#rot.docked .duo .vid", es => es.map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom, r: r.right }; }));
/* Shorts: at least 52px (YouTube's 48px rail + 4) of the player past each side. -> the narrowest Short tile */
const railCropped = async page => {
  const shorts = await page.$$eval("#rot.docked .duo .vid.short", vs => vs.map(v => {
    const tr = v.getBoundingClientRect(), fr = v.querySelector("iframe").getBoundingClientRect();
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
const post = (page, id, event) => page.evaluate(({ id, event }) => [...document.querySelectorAll("#rot iframe")].find(f => f.src.includes(id)).contentWindow.postMessage(JSON.stringify({ event }), "https://www.youtube-nocookie.com"), { id, event });
const state1 = (page, n) => page.waitForFunction(n => (window.__state1 || 0) >= n, n, { timeout: 8000 });
const reveal = async (page, n) => { await play(page); await state1(page, n); await page.clock.runFor(4400); };
/* the hold is over: wait for the state, not for an exact clock. Playwright 1.56.1's page.clock loses time when a message lands in the middle of its own
   tick (measured: 4400 ms asked, 3880 ms moved, 8 of 8; 1.63 is right), so "runFor(400), then read" was red in CI with a correct page (TQ-DB2A2F). */
const shown = page => page.waitForFunction(() => { const vs = [...document.querySelectorAll("#rot.docked .duo .vid")]; return vs.length > 0 && vs.every(v => v.dataset.state === "video"); }, null, { timeout: 12000 });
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
      assert.ok(t.sk && t.still === false, `tile ${i} skeleton is visible (wireframe only, no picture)`);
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
    await freeze(page);   // stop the clock while the 8 reports arrive: runFor(4000) is 4 s after the last report, no real-time leak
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
      const wireOnly = t.sk && !t.still, picture = t.still && !t.video, video = t.video;
      assert.equal([wireOnly, picture, video].filter(Boolean).length, 1, `tile ${i} is exactly one state: wireframe only, picture, or video`);
    }
    assert.deepEqual([...new Set(playing)].sort(), cats.map(x => x[1][0][0]).sort(), "every tile's player reported playing");
    await c.close();
  });

  await step("a real still picture: all 8 tiles show it before any player plays with 0 wireframe-only tiles; test-play of one tile shows the video there and its picture is gone (opacity 0) while the other 7 keep the picture; a 120 px 404 picture leaves 8 of 8 wireframe only, still false", async () => {
    const { c, page } = await open(cats, new Set(), new Set(), false, undefined, "real");
    await page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo .vid .still")].every(st => { const img = st.querySelector("img"); return !st.hidden && getComputedStyle(st).display !== "none" && +getComputedStyle(st).opacity > 0 && img && img.naturalWidth > 120; }), null, { timeout: 12000 });
    const before = await tiles(page); assert.equal(before.length, 8, "8 docked tiles"); assert.ok(before.every(t => t.state === "skeleton" && !t.video && t.still), "all 8 tiles show the real picture before any player plays"); assert.equal(before.filter(t => t.sk && !t.still).length, 0, "0 wireframe-only tiles");
    const id = await page.$eval("#rot.docked .duo .vid iframe", f => new URL(f.src).pathname.split("/").pop()); await post(page, id, "test-play"); await state1(page, 1); await page.clock.runFor(4400);
    await page.waitForFunction(id => { const v = [...document.querySelectorAll("#rot.docked .duo .vid")].find(v => v.querySelector("iframe").src.includes("/embed/" + id)), st = v && v.querySelector(".still"); return !!st && v.dataset.state === "video" && +getComputedStyle(st).opacity === 0; }, id, { timeout: 12000 }); const after = await tiles(page); assert.equal(after[0].state, "video", "the played tile is video"); assert.ok(after[0].video && !after[0].sk && after[0].still === false, "the played tile shows the video and its picture is gone"); assert.equal(await page.$eval("#rot.docked .duo .vid .still", st => +getComputedStyle(st).opacity), 0, "the played tile's picture is opacity 0"); assert.ok(after.slice(1).every(t => t.state === "skeleton" && !t.video && t.still), "the other 7 tiles still show the picture");
    await c.close(); const low = await open(cats, new Set(), new Set(), false, undefined, "120"); await low.page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo .vid .still")].every(st => st.hidden), null, { timeout: 12000 });
    const st120 = await tiles(low.page); assert.equal(st120.length, 8, "8 docked tiles"); assert.ok(st120.every(t => t.still === false), "the 120 px 404 picture is never seen"); assert.equal(st120.filter(t => t.sk && !t.still).length, 8, "8 of 8 tiles are wireframe only with the 120 px 404 picture"); await low.c.close();
  });

  await step("a 404 tile is skeleton, then its same-category replacement plays", async () => {
    const cats3 = [["A", [v("aaaaaaaaaa1"), v("aaaaaaaaaa2", 1)]], ["B", [v("bbbbbbbbbb1"), v("bbbbbbbbbb2")]], ["C", [v("cccccccccc1"), v("cccccccccc2")]]];
    const { c, page, playing, seen } = await open(cats3, new Set([0]));
    const aIds = cats3[0][1].map(x => x[0]);
    await until(() => seen.some(id => aIds.includes(id)), "the dead tile was requested");
    const aSeen = seen.filter(id => aIds.includes(id));
    const deadId = aSeen[0], spare = aIds.find(id => id !== deadId);
    // waits for the dead stub's onError to reach the page and swap() to move that tile's iframe src off deadId; no page event exists for it
    await page.waitForFunction(d => [...document.querySelectorAll("#rot iframe")].every(f => !f.src.includes("/embed/" + d)), deadId, { timeout: 20000 });
    await until(() => seen.includes(spare), "the replacement was requested");
    const mid = await page.$$eval("#rot .vid", (vs, s) => { const v = vs.find(v => v.querySelector("iframe").src.includes("/embed/" + s)); return v && { state: v.dataset.state, video: getComputedStyle(v.querySelector("iframe")).visibility !== "hidden", sk: getComputedStyle(v.querySelector(".sk")).display !== "none" }; }, spare);
    assert.deepEqual(mid, { state: "skeleton", video: false, sk: true }, "the tile is skeleton while the replacement loads");
    assert.ok((await tiles(page)).every(t => t.sk && t.still === false), "the tile is skeleton while the replacement loads (wireframe only, no picture)");
    await reveal(page, 3);
    await page.waitForFunction(s => [...document.querySelectorAll("#rot .vid")].some(v => v.querySelector("iframe").src.includes("/embed/" + s) && v.dataset.state === "video"), spare, { timeout: 12000 });
    await until(() => new Set(playing).size === 3, "all 3 players reported playing");
    const fin = await page.$$eval("#rot .vid", (vs, s) => { const v = vs.find(v => v.querySelector("iframe").src.includes("/embed/" + s)); return v && { state: v.dataset.state, video: getComputedStyle(v.querySelector("iframe")).visibility !== "hidden", sk: getComputedStyle(v.querySelector(".sk")).display !== "none" }; }, spare);
    assert.deepEqual(fin, { state: "video", video: true, sk: false }, "the replacement plays as the video");
    assert.equal([...new Set(seen)].filter(id => id === deadId).length, 1, `the 404 id was requested once: ${[...new Set(seen)]}`);
    const bIds = cats3[1][1].map(x => x[0]), bId = bIds.find(id => seen.includes(id)), b2 = bIds.find(id => id !== bId);
    await post(page, bId, "test-error");
    await until(() => seen.includes(b2), "B swapped to its spare");
    await freeze(page);   // stop the clock: the swapped tile's hold checks are exact, not real time plus the wait
    await post(page, b2, "test-play"); await state1(page, 4); await page.clock.runFor(4000);
    assert.equal(await page.$$eval("#rot .vid", (vs, id) => vs.find(v => v.querySelector("iframe").src.includes(id))?.dataset.state, b2), "skeleton", "a swapped tile holds again for its new video");
    await page.clock.runFor(400);
    await shown(page);
    assert.equal(await page.$$eval("#rot .vid", (vs, id) => vs.find(v => v.querySelector("iframe").src.includes(id))?.dataset.state, b2), "video", "the swapped tile shows after the hold");
    await c.close();
  });

  await step("a category with no spare stays skeleton", async () => {
    const { c, page, playing, seen, told } = await open(cats, new Set([0]));
    const deadId = cats[0][1][0][0];
    await until(() => told.includes(deadId), "the dead tile reported onError");
    const d = await page.$$eval("#rot .vid", (vs, d) => { const v = vs.find(v => v.querySelector("iframe").src.includes("/embed/" + d)); return v && { state: v.dataset.state, video: getComputedStyle(v.querySelector("iframe")).visibility !== "hidden", sk: getComputedStyle(v.querySelector(".sk")).display !== "none" }; }, deadId);
    assert.deepEqual(d, { state: "skeleton", video: false, sk: true }, "the no-spare tile stays skeleton");
    assert.ok((await tiles(page)).every(t => t.sk && t.still === false), "the no-spare tile stays skeleton (wireframe only, no picture)");
    await until(() => new Set(seen).size >= 8, "the 8 initial embeds were requested");
    assert.equal(new Set(seen).size, 8, `only the 8 initial embeds: ${[...new Set(seen)]}`);
    await reveal(page, 7);
    await page.waitForFunction(n => [...document.querySelectorAll("#rot.docked .duo .vid")].filter(v => v.dataset.state === "video").length === n, 7, { timeout: 12000 });
    await until(() => new Set(playing).size === 7, "the 7 good players reported playing");
    const after = await page.$$eval("#rot .vid", (vs, d) => { const v = vs.find(v => v.querySelector("iframe").src.includes("/embed/" + d)); return v && { state: v.dataset.state, video: getComputedStyle(v.querySelector("iframe")).visibility !== "hidden", sk: getComputedStyle(v.querySelector(".sk")).display !== "none" }; }, deadId);
    assert.deepEqual(after, { state: "skeleton", video: false, sk: true }, "the no-spare tile stays skeleton while the other 7 play");
    const deadTiles = (await tiles(page)).filter(t => t.state === "skeleton"); assert.ok(deadTiles.length === 1 && deadTiles[0].sk && deadTiles[0].still === false, "the no-spare tile stays skeleton while the other 7 play (wireframe only, no picture)");
    await c.close();
  });

  await step("buffering after play returns the tile to the skeleton until its player reports playing again", async () => {
    const { c, page, playing } = await open(cats);
    await reveal(page, 8);
    await page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo .vid")].every(v => v.dataset.state === "video"), null, { timeout: 12000 });
    await until(() => new Set(playing).size === 8, "all 8 players reported playing");
    await page.evaluate(() => document.querySelectorAll("#rot iframe").forEach(f => { try { f.contentWindow.postMessage(JSON.stringify({ event: "test-buffer" }), "https://www.youtube-nocookie.com"); } catch { /* */ } }));
    await page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo .vid")].every(v => v.dataset.state === "skeleton"), null, { timeout: 12000 });
    for (const [i, t] of (await tiles(page)).entries()) { assert.equal(t.state, "skeleton", `tile ${i} buffers skeleton`); assert.ok(t.sk && !t.video && t.still === false, `tile ${i} skeleton visible (wireframe only), video hidden`); }
    await freeze(page);   // stop the clock while the 8 reports arrive: runFor(4000) is 4 s after the last report, no real-time leak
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
    await freeze(page);   // stop the clock while the 8 reports arrive: runFor(4000) is 4 s after the last report, no real-time leak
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

  await step("fold in the first hold keeps skeleton and restarts the hold", async () => {
    const { c, page, paused } = await open([["A", [v("aaaaaaaaaa1"), v("aaaaaaaaaa2")]]]);
    await freeze(page);   // stop the clock: the first-hold, restart and 4 s hold checks are exact
    await play(page); await state1(page, 1); await page.clock.runFor(1000);
    assert.ok((await tiles(page)).every(t => t.state === "skeleton"), "1 s into the first hold still skeleton");
    await page.evaluate(() => window.stemBrainrot.fold());
    await page.clock.runFor(10100);   // a fold pauses after the 10 s keep
    await until(() => paused.length === 1, "paused in the first hold");
    await page.waitForFunction(() => [...document.querySelectorAll("#rot.docked .duo .vid")].every(v => v.dataset.state === "skeleton"), null, { timeout: 12000 });
    assert.ok((await tiles(page)).every(t => t.state === "skeleton"), "after the late pause (out of sight) the tile holds again");
    await page.click("#rot .rot-link"); await state1(page, 2); await page.clock.runFor(4000);
    assert.ok((await tiles(page)).every(t => t.state === "skeleton"), "hold restarts from the next state 1");
    await page.clock.runFor(400); await shown(page); assert.ok((await tiles(page)).every(t => t.state === "video"), "video after the restarted hold");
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
    const { c, page, paused, played, told } = await open([["A", [v("aaaaaaaaaa1")]]]);
    const state = async () => (await tiles(page))[0].state;
    await reveal(page, 1); await shown(page);
    assert.equal(await state(), "video", "first show");
    await freeze(page);   // stop the clock: the loop and long-hide hold checks at 4 s are exact
    await post(page, "aaaaaaaaaa1", "test-loop"); await state1(page, 2);
    assert.equal(await state(), "skeleton", "the loop covers the tile at once");
    await page.clock.runFor(4000);
    assert.equal(await state(), "skeleton", "the loop holds past the sign (3.9-4.0 s)");
    await page.clock.runFor(400); await shown(page);
    assert.equal(await state(), "video", "after the loop's hold");
    await page.evaluate(() => window.stemBrainrot.fold());
    await page.clock.runFor(5000);
    await page.click("#rot .rot-link");
    assert.equal(await state(), "video", "a short hide + show: no wait");
    await page.clock.runFor(11000);
    const t0 = told.length; await post(page, "aaaaaaaaaa1", "test-ping"); await until(() => told.length === t0 + 1, "the short hide sent no command");
    assert.equal(paused.length + played.length, 0, "a short hide + show never stops the player");
    await page.evaluate(() => window.stemBrainrot.fold());
    await page.clock.runFor(10100);
    await until(() => paused.length === 1, "a long hide pauses");
    await page.evaluate(() => { document.querySelector("#rot .rot-link").click(); window.stemBrainrot.sync(); });
    await state1(page, 3);
    await until(() => played.length >= 1, "one playVideo");
    assert.equal(played.length, 1, "a long hide + show: one playVideo, though playAll ran twice");
    await page.clock.runFor(4000);
    assert.equal(await state(), "skeleton", "a long hide + show holds past the sign");
    await page.clock.runFor(400); await shown(page);
    const t1 = told.length; await post(page, "aaaaaaaaaa1", "test-ping"); await until(() => told.length === t1 + 1, "the hold sent no second playVideo");
    assert.equal(played.length, 1, "a long hide + show: still one playVideo after the hold");
    assert.equal(await state(), "video", "after the long hide's hold");
    await c.close();
  });
  await step("a parked player that says it has not started is paused only once it plays", async () => {
    const { c, page, paused, told } = await open([["A", [v("uuuuuuuuuu1")]]], new Set(), new Set(), true);
    const send = event => page.$eval("#rot iframe", (f, event) => f.contentWindow.postMessage(JSON.stringify({ event }), "*"), event);
    await page.clock.runFor(1000); await send("test-ping"); await until(() => told.length === 1, "the player has had every command");
    assert.equal(paused.length, 0, "no pause before the first start");
    await send("test-play");
    await until(() => paused.length === 1, "paused as it plays, no 10 s keep");
    await c.close();
  });
  await step("a dock built parked (never on screen) pauses its player at once", async () => {
    const { c, page, paused, played } = await open([["A", [v("aaaaaaaaaa1")]]], new Set(), new Set(), true);
    await until(() => paused.length === 1, "paused right after the first message, no 10 s keep");
    assert.equal(played.length, 0, "never told to play");
    // the first show moves the dock into the page in the next frame, and a moved iframe reloads: the stub's /__played/ note can die with the old
    // document (the command did arrive; 4 of 58 runs, Playwright 1.56.1). So the move waits until the note is in.
    await page.evaluate(() => { const raf = window.requestAnimationFrame, held = []; window.requestAnimationFrame = f => held.push(f);
      window.__move = () => { window.requestAnimationFrame = raf; held.forEach(f => raf(f)); };
      window.__show = true; window.stemBrainrot.sync(); });
    await until(() => played.length === 1, "the first show plays it", 160);
    await page.evaluate(() => window.__move());
    await page.waitForFunction(() => document.querySelector("#rot.docked:not(.parked) .vid iframe"), null, { timeout: 8000 });
    await c.close();
  });

  await step("a player the browser paused while the tab was away gets one playVideo, on tab return or on Show", async () => {
    const { c, page, playing, told, played } = await open([["A", [v("aaaaaaaaaa1")]], ["B", [v("bbbbbbbbbb1")]]]);
    await reveal(page, 2);
    await until(() => new Set(playing).size === 2, "both players reported playing before the return");
    const tab = hidden => page.evaluate(h => { Object.defineProperty(document, "hidden", { configurable: true, get: () => h }); document.dispatchEvent(new Event("visibilitychange")); }, hidden);
    const ping = async () => { const t = told.length; await post(page, "aaaaaaaaaa1", "test-ping"); await until(() => told.length === t + 1, "ping answered"); };
    await tab(true);
    await post(page, "aaaaaaaaaa1", "test-pause");
    await page.waitForFunction(() => document.querySelector('#rot iframe[src*="aaaaaaaaaa1"]').parentElement.dataset.state === "skeleton", null, { timeout: 8000 });
    await tab(false);
    await until(() => played.length === 1, "one playVideo");
    await state1(page, 3); await page.clock.runFor(4350); await shown(page);
    assert.equal(await page.$eval('#rot iframe[src*="aaaaaaaaaa1"]', f => f.parentElement.dataset.state), "video", "the video is back after the hold");
    await tab(true); await tab(false);
    const n = playing.length;   // a command of that return would reach a player before this later message does
    await play(page); await until(() => playing.length === n + 2, "both players answered"); await ping();
    assert.deepEqual(played, ["aaaaaaaaaa1"], "a player that never stopped, or runs again, gets no command");
    // folded, paused by the browser while away: nothing on tab return, one playVideo on Show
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
    await state1(page, seen + 1); await page.clock.runFor(4350); await shown(page);
    assert.equal(await page.$eval('#rot iframe[src*="aaaaaaaaaa1"]', f => f.parentElement.dataset.state), "video", "the picture is back after the hold");
    await c.close();
  });
} finally { await b.close(); srv.kill(); }
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log("all ok");
