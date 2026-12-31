// The brainrot dock: flag off = main's dock exactly; html.ui-v7 (forced with localStorage stem-ui=v7, like tests/brainrot-skeleton.smoke.mjs)
// = the PR-E dock. Flag off (W105, todo 135): 5 slots (one per category), slots 4-5 wait for the sideways scroll (data-src +
// loading="lazy"), a dead player's slot takes its category's next unused video (else another category's unused video; nothing free = the
// slot keeps YouTube's message), and 153 is never swapped. PR-E (v7): 8 slots, every slot preloaded at mount (no data-src, no
// loading="lazy"), and each tile shows the splash's auto-skeleton until ITS player reports playing; a dead player's tile stays skeleton
// while its slot takes the next unused video. No request leaves for YouTube: brainrot.js is served with a small fixture CATS block, and
// every youtube-nocookie /embed/<id> is a stub player that speaks the IFrame API's postMessage protocol (the page sends
// {"event":"listening"} until it hears back, then a "command" addEventListener onError; the player answers with
// {"event":"onError","info":<code>} posted to the embed URL's origin parameter, so a missing / wrong origin = no message = red). The stub
// never reports playing, so a v7 tile stays skeleton after a swap; the skeleton smoke covers the replacement's playing switch.
// usage: node tests/brainrot.pw.mjs http://localhost:8812   (CI: tests/run-all.sh starts the shared serve.py and passes its URL)
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const BASE = process.argv[2] || "http://localhost:8812";
const YT = "https://www.youtube-nocookie.com";

/* the stub player: once the page listens and asks for onError, a dead id reports its code (to the origin the URL names), then says so */
const stub = code => `<!doctype html><body style="margin:0;background:#000"><script>
const q = new URLSearchParams(location.search), id = location.pathname.split("/").pop();
let told = false;
addEventListener("message", e => {
  let m; try { m = JSON.parse(e.data); } catch { return; }
  if (m.event === "listening") parent.postMessage(JSON.stringify({ event: "initialDelivery", info: {}, id: m.id, channel: "widget" }), q.get("origin"));
  if (${code} && !told && m.event === "command" && m.func === "addEventListener" && m.args[0] === "onError") {
    told = true;
    parent.postMessage(JSON.stringify({ event: "onError", info: ${code}, id: m.id, channel: "widget" }), q.get("origin"));
    fetch("/__told/" + id);
  }
});
</script></body>`;

let fails = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); } catch (e) { fails++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); }
}
const b = await launchBrowser(pw, { args: ["--no-sandbox"] });

/* one page on the sugar start page (the players warm up parked, all built: one per category, up to 5 flag off / 8 v7): cats = the
   fixture CATS, verdict(id, seen) = the code the stub reports for that id (0 = plays); v7 = force html.ui-v7 (stem-ui=v7); seen = the ids
   requested so far, in order. -> { page, seen, told, other, ids() } */
async function open(cats, verdict, { v7 = false } = {}) {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
  const seen = [], told = [], other = [], stills = [];
  await c.route(/\/brainrot\.js(\?|$)/, async r => {
    const res = await r.fetch(), js = await res.text();
    const body = js.replace(/(\/\* list:start[^\n]*\n).*?(\n *\/\/ list:end)/s, (_, a, z) => `${a}  const CATS = ${JSON.stringify(cats)};${z}`);
    assert.notEqual(body, js, "the fixture CATS went in");
    await r.fulfill({ response: res, body });
  });
  await c.route(/youtube|ytimg|googlevideo/, async r => {
    const u = new URL(r.request().url());
    const still = u.origin === "https://i.ytimg.com" && u.pathname.match(/^\/vi\/([^/]+)\/hq720\.jpg$/);
    if (still) { stills.push(still[1]); return r.abort(); }
    if (u.origin === YT && u.pathname.startsWith("/embed/")) {
      const id = u.pathname.split("/").pop(); const code = verdict(id, seen.slice()); seen.push(id);
      return r.fulfill({ contentType: "text/html", body: stub(code) });
    }
    if (u.origin === YT && u.pathname.startsWith("/__told/")) { told.push(u.pathname.split("/").pop()); return r.fulfill({ body: "" }); }
    other.push(u.href); return r.abort();
  });
  await c.addInitScript(v => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-ui", v ? "v7" : "off"); } catch { /* */ } }, v7);
  const page = await c.newPage();
  await page.goto(BASE + "/");
  if (v7) await page.waitForFunction(() => document.documentElement.classList.contains("ui-v7"), null, { timeout: 8000 });
  await page.waitForFunction(n => document.querySelectorAll("#rot iframe").length === n, Math.min(cats.length, v7 ? 8 : 5), { timeout: 8000 });   // one per category, up to 5 (flag off) / 8 (PR-E)
  if (!v7) await page.evaluate(() => document.querySelectorAll("#rot iframe").forEach(f => f.removeAttribute("loading")));   // the lazy third, parked off screen, loads too (4-5 wait for a scroll: no src yet)
  const ids = () => page.$$eval("#rot iframe", fs => fs.map(f => new URL(f.src || f.dataset.src).pathname.split("/").pop()));
  return { c, page, seen, told, other, stills, ids };
}
const catOf = (cats, id) => cats.findIndex(([, v]) => v.some(x => x[0] === id));
const v = (id, short = 0) => [id, `Video ${id}`, short];
/* a bounded wait on what the test itself records (the stub players' requests), not on the clock: 50 ms steps to an 8 s deadline */
const until = async (get, what, tries = 160) => { for (let i = 0; i < tries; i++) { const got = get(); if (got) return got; await new Promise(r => setTimeout(r, 50)); } throw new Error("never came: " + what); };
const allSkeleton = page => page.$$eval("#rot .vid", vs => vs.every(v => { const st = v.querySelector(".still"), img = st && st.querySelector("img"), cs = st && getComputedStyle(st); const still = !!st && !st.hidden && cs.display !== "none" && +cs.opacity > 0 && !!img && img.naturalWidth > 120; return v.dataset.state === "skeleton" && v.querySelector("iframe") && getComputedStyle(v.querySelector("iframe")).visibility === "hidden" && !still; }));

await step("the embed asks for the JS API, for this page's origin only (enablejsapi=1, origin=)", async () => {
  const { c, page, stills } = await open([["A", [v("aaaaaaaaaa1")]], ["B", [v("bbbbbbbbbb1")]], ["C", [v("cccccccccc1")]]], () => 0);
  const u = new URL(await page.$eval("#rot iframe", f => f.src));
  assert.equal(u.origin, YT, "still the no-cookie host");
  assert.equal(u.searchParams.get("enablejsapi"), "1");
  assert.equal(u.searchParams.get("origin"), new URL(BASE).origin);
  assert.deepEqual(stills, [], "flag off has no still pictures");
  await c.close();
});

await step("a video that can't be embedded (150) is swapped for an unused one of the same category; the others stay", async () => {
  const cats = [["A", [v("aaaaaaaaaa1"), v("aaaaaaaaaa2", 1)]], ["B", [v("bbbbbbbbbb1"), v("bbbbbbbbbb2")]], ["C", [v("cccccccccc1"), v("cccccccccc2")]]];
  const first = new Map();                                              // the first id asked for in each category is dead
  const { c, page, ids, seen, told, other, stills } = await open(cats, id => { const k = catOf(cats, id); if (!first.has(k)) first.set(k, id); return first.get(k) === id ? 150 : 0; });
  await until(() => first.size >= 3 && told.length >= 3, "all 3 slots asked for their first video and reported 150");
  await page.waitForFunction(dead => [...document.querySelectorAll("#rot iframe")].every(f => !dead.some(d => (f.src || f.dataset.src).includes("/embed/" + d))), [...first.values()], { timeout: 8000 });
  const dead = [...first.values()], now = await ids();
  assert.equal(dead.length, 3, `all 3 slots loaded: ${seen}`);
  assert.deepEqual(now.filter(id => dead.includes(id)), [], `a dead video still shows: ${now} (dead ${dead})`);
  assert.equal(new Set(now).size, 3, `no repeat: ${now}`);
  assert.deepEqual(now.map(id => catOf(cats, id)).sort(), [0, 1, 2], "each slot stays in its category");
  const a = now.find(id => id[0] === "a");
  assert.equal(await page.$eval(`#rot iframe[src*="${a}"]`, f => [f.parentElement.classList.contains("short"), f.title].join("|")), `${a.endsWith("2")}|Video ${a}, muted`, "the new video's Short flag and title");
  assert.deepEqual(other, [], "a request went to YouTube");
  assert.deepEqual(stills, [], "flag off has no still pictures");
  assert.equal(seen.length, 6, `3 initial + 3 same-category swaps: ${seen}`);
  await c.close();
});

await step("its category used up: another category's unused video; nothing left: the slot keeps YouTube's message (no loop)", async () => {
  const cats = [["A", [v("aaaaaaaaaa1"), v("aaaaaaaaaa2")]], ["B", [v("bbbbbbbbbb1")]], ["C", [v("cccccccccc1")]]];
  const { c, page, ids, seen, told, other, stills } = await open(cats, id => (id[0] === "a" ? 0 : 101));
  await until(() => told.includes("bbbbbbbbbb1") && told.includes("cccccccccc1"), "B and C reported 101");
  assert.equal(told.length, 2, `B and C reported 101: ${told}`);
  await page.waitForFunction(() => [...document.querySelectorAll("#rot iframe")].filter(f => f.src.includes("/embed/aaaaaaaaaa")).length === 2, null, { timeout: 8000 });
  await page.waitForTimeout(500);                                       // keep: quiet window — the asserts below prove no stray swap (a negative needs one)
  const now = await ids();
  assert.equal(new Set(now).size, 3, `no repeat: ${now}`);
  assert.deepEqual(now.filter(id => id[0] === "a").sort(), ["aaaaaaaaaa1", "aaaaaaaaaa2"], `the one free video took a dead slot: ${now}`);
  assert.equal(now.filter(id => id[0] !== "a").length, 1, `the other dead slot is left as it was: ${now}`);
  assert.equal(seen.filter(id => id[0] === "a").length, 2, `each A video was loaded once: ${seen}`);
  assert.equal(seen.length, 4, `3 initial + 1 borrow: ${seen}`);
  assert.deepEqual(other, [], "a request went to YouTube");
  assert.deepEqual(stills, [], "flag off has no still pictures");
  await c.close();
});

await step("153 (no Referer: every video would fail the same) is not swapped", async () => {
  const cats = [["A", [v("aaaaaaaaaa1"), v("aaaaaaaaaa2")]], ["B", [v("bbbbbbbbbb1"), v("bbbbbbbbbb2")]], ["C", [v("cccccccccc1"), v("cccccccccc2")]]];
  const { c, page, ids, seen, told, stills } = await open(cats, () => 153);
  const at0 = await ids();
  await until(() => told.length >= 3, "the 3 stubs reported 153");
  assert.equal(told.length, 3, `the 3 stubs reported 153: ${told}`);
  await page.waitForTimeout(500);                                       // keep: quiet window — the assert below proves 153 is never swapped
  assert.deepEqual(await ids(), at0, "a 153 video was swapped");
  assert.equal(seen.length, 3, `a replacement was requested: ${seen}`);
  assert.deepEqual(stills, [], "flag off has no still pictures");
  await c.close();
});

await step("8 categories, 5 slots (W135b): a dead one is swapped for its category's unused video, never one waiting in slots 4-6", async () => {
  const cats = "abcdefgh".split("").map(x => [x.toUpperCase(), [v(x.repeat(10) + "1"), v(x.repeat(10) + "2")]]);
  const first = new Map();
  const { c, page, ids, seen, stills } = await open(cats, id => { const k = catOf(cats, id); if (!first.has(k)) first.set(k, id); return first.get(k) === id ? 150 : 0; });
  const at0 = await ids();
  assert.equal(new Set(at0.map(id => catOf(cats, id))).size, 5, `5 slots, 5 categories: ${at0}`);
  await until(() => first.size >= 3, "slots 1-3 load (4-6 wait for a scroll)");   // slots 1-3 load (4-6 wait for a scroll)
  await page.waitForFunction(dead => [...document.querySelectorAll("#rot iframe")].every(f => !dead.some(d => (f.src || f.dataset.src).includes("/embed/" + d))), [...first.values()], { timeout: 8000 });
  const now = await ids();
  assert.equal(new Set(now).size, 5, `no repeat across all 5: ${now} (asked ${seen})`);
  assert.deepEqual(now.map(id => catOf(cats, id)), at0.map(id => catOf(cats, id)), "each slot stays in its category");
  assert.deepEqual(now.slice(3), at0.slice(3), "slots 4-6 untouched, still unloaded");
  assert.deepEqual(stills, [], "flag off has no still pictures");
  await c.close();
});

await step("5 categories of one video each: a dead slot has nothing free (the other 4 are all shown) and keeps YouTube's message", async () => {
  const cats = "abcde".split("").map(x => [x.toUpperCase(), [v(x.repeat(10) + "1")]]);
  const { c, page, ids, told, stills } = await open(cats, (id, seen) => (seen.length ? 0 : 150));   // the first asked is dead
  const at0 = await ids();
  await until(() => told.length >= 1, "the first stub reported 150");
  assert.equal(told.length, 1, `one 150: ${told}`);
  await page.waitForTimeout(500);                                       // keep: quiet window — the asserts below prove the dead slot never loops
  assert.deepEqual(await ids(), at0, "the dead id stays; no loop");
  assert.equal(new Set(at0).size, 5, `no repeat: ${at0}`);
  assert.ok(at0.includes(told[0]), `the dead slot was left as it was: ${at0}`);
  assert.deepEqual(stills, [], "flag off has no still pictures");
  await c.close();
});

/* PR-E: html.ui-v7 forced with stem-ui=v7 (the smoke's way). The stub never reports playing, so every tile stays on the skeleton. */
await step("PR-E/v7: 8 categories, 8 slots, every slot preloaded at mount; a dead one is swapped for its category's unused video; the tiles stay skeleton", async () => {
  const cats = "abcdefgh".split("").map(x => [x.toUpperCase(), [v(x.repeat(10) + "1"), v(x.repeat(10) + "2")]]);
  const first = new Map();
  const { c, page, ids, seen, told, other, stills } = await open(cats, id => { const k = catOf(cats, id); if (!first.has(k)) first.set(k, id); return first.get(k) === id ? 150 : 0; }, { v7: true });
  const at0 = await ids();
  assert.equal(new Set(at0.map(id => catOf(cats, id))).size, 8, `8 slots, 8 categories: ${at0}`);
  assert.ok(await page.$$eval("#rot iframe", fs => fs.every(f => f.hasAttribute("src") && !f.hasAttribute("data-src") && !f.hasAttribute("loading"))), "all 8 slots are preloaded at mount (src, no data-src, no loading=lazy)");
  assert.equal(await allSkeleton(page), true, "every tile starts skeleton, with no video before its player plays");
  await until(() => first.size >= 8 && told.length >= 8, "all 8 slots load and report 150");
  await page.waitForFunction(dead => [...document.querySelectorAll("#rot iframe")].every(f => !dead.some(d => (f.src || f.dataset.src).includes("/embed/" + d))), [...first.values()], { timeout: 8000 });
  const now = await ids();
  assert.equal(new Set(now).size, 8, `no repeat across all 8: ${now} (asked ${seen})`);
  assert.deepEqual(now.map(id => catOf(cats, id)), at0.map(id => catOf(cats, id)), "each slot stays in its category");
  assert.equal(seen.length, 16, `8 initial + 8 same-category swaps: ${seen}`);
  assert.equal(await allSkeleton(page), true, "the swapped tiles stay skeleton until the replacements play");
  await until(() => stills.length >= 8, "still pictures were requested for the tiles"); const tileIds = new Set([...at0, ...now]); assert.ok(stills.every(id => tileIds.has(id)) && other.length === 0, `stills holds only ids that were on a tile and other is empty: stills=${stills} other=${other}`);
  await c.close();
});

await step("PR-E/v7: its category used up: another category's unused video takes the slot; nothing left: the other slot stays skeleton", async () => {
  const cats = [["A", [v("aaaaaaaaaa1"), v("aaaaaaaaaa2")]], ["B", [v("bbbbbbbbbb1")]], ["C", [v("cccccccccc1")]]];
  const { c, page, ids, seen, told } = await open(cats, id => (id[0] === "a" ? 0 : 101), { v7: true });
  await until(() => told.includes("bbbbbbbbbb1") && told.includes("cccccccccc1"), "B and C reported 101");
  assert.equal(told.length, 2, `B and C reported 101: ${told}`);
  await page.waitForFunction(() => [...document.querySelectorAll("#rot iframe")].filter(f => f.src.includes("/embed/aaaaaaaaaa")).length === 2, null, { timeout: 8000 });
  const now = await ids();
  assert.equal(new Set(now).size, 3, `no repeat: ${now}`);
  assert.deepEqual(now.filter(id => id[0] === "a").sort(), ["aaaaaaaaaa1", "aaaaaaaaaa2"], `the one free video took a dead slot: ${now}`);
  assert.equal(now.filter(id => id[0] !== "a").length, 1, `the other dead slot is left as it was: ${now}`);
  assert.equal(seen.filter(id => id[0] === "a").length, 2, `each A video was loaded once: ${seen}`);
  assert.equal(seen.length, 4, `3 initial + 1 borrow: ${seen}`);
  assert.equal(await allSkeleton(page), true, "the dead slots stay skeleton");
  await c.close();
});

await step("PR-E/v7: 153 (no Referer) stays skeleton, with no replacement", async () => {
  const cats = [["A", [v("aaaaaaaaaa1"), v("aaaaaaaaaa2")]], ["B", [v("bbbbbbbbbb1"), v("bbbbbbbbbb2")]], ["C", [v("cccccccccc1"), v("cccccccccc2")]]];
  const { c, page, ids, seen, told } = await open(cats, () => 153, { v7: true });
  const at0 = await ids();
  await until(() => told.length >= 3, "the 3 stubs reported 153");
  assert.deepEqual(await ids(), at0, "a 153 video was swapped");
  assert.equal(seen.length, 3, `a replacement was requested: ${seen}`);
  assert.equal(await allSkeleton(page), true, "the 153 tiles stay skeleton");
  await c.close();
});

await step("PR-E/v7: 5 categories of one video each: a dead slot stays skeleton; no replacement, no loop", async () => {
  const cats = "abcde".split("").map(x => [x.toUpperCase(), [v(x.repeat(10) + "1")]]);
  const { c, page, ids, seen, told } = await open(cats, (id, seen) => (seen.length ? 0 : 150), { v7: true });
  const at0 = await ids();
  await until(() => told.length >= 1, "the first stub reported 150");
  assert.deepEqual(await ids(), at0, "the dead id stays; no loop");
  assert.equal(seen.length, 5, `5 initial requests, no replacement: ${seen}`);
  assert.equal(await page.$$eval("#rot .vid", (vs, dead) => vs.filter(v => v.querySelector("iframe").src.includes("/embed/" + dead)).every(v => v.dataset.state === "skeleton"), told[0]), true, "the dead slot stays skeleton");
  await c.close();
});

await b.close();
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log("all ok");
