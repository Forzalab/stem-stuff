// W105 swap kept (owner, Nov 30): a dead player shows the auto-skeleton while its slot takes its category's next unused video; the
// replacement shows when its player reports playing. If the category has no unused video left, the tile stays skeleton (no cross-category
// borrow). Every slot is preloaded at mount. No request leaves for YouTube: brainrot.js is served with a small fixture CATS block, and every
// youtube-nocookie /embed/<id> is a stub player that speaks the IFrame API's postMessage protocol (the page sends {"event":"listening"}
// until it hears back, then a "command" addEventListener onError; the player answers with {"event":"onError","info":<code>} posted to the
// embed URL's origin parameter, so a missing / wrong origin = no message = red). The stub never reports playing, so a swapped tile stays
// skeleton in this test; the skeleton smoke covers the replacement's playing switch.
// usage: node tests/brainrot.pw.mjs http://localhost:8812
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

/* one page on the sugar start page (the players warm up parked, all built: one per category, up to 5): cats = the fixture CATS,
   verdict(id, seen) = the code the stub reports for that id (0 = plays); seen = the ids requested so far, in order. -> { page, seen, told, ids() } */
async function open(cats, verdict) {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
  const seen = [], told = [], other = [];
  await c.route(/\/brainrot\.js(\?|$)/, async r => {
    const res = await r.fetch(), js = await res.text();
    const body = js.replace(/(\/\* list:start[^\n]*\n).*?(\n *\/\/ list:end)/s, (_, a, z) => `${a}  const CATS = ${JSON.stringify(cats)};${z}`);
    assert.notEqual(body, js, "the fixture CATS went in");
    await r.fulfill({ response: res, body });
  });
  await c.route(/youtube|ytimg|googlevideo/, async r => {
    const u = new URL(r.request().url());
    if (u.origin === YT && u.pathname.startsWith("/embed/")) {
      const id = u.pathname.split("/").pop(); const code = verdict(id, seen.slice()); seen.push(id);
      return r.fulfill({ contentType: "text/html", body: stub(code) });
    }
    if (u.origin === YT && u.pathname.startsWith("/__told/")) { told.push(u.pathname.split("/").pop()); return r.fulfill({ body: "" }); }
    other.push(u.href); return r.abort();
  });
  await c.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); } catch { /* */ } });
  const page = await c.newPage();
  await page.goto(BASE + "/");
  await page.waitForFunction(n => document.querySelectorAll("#rot iframe").length === n, Math.min(cats.length, 5), { timeout: 8000 });   // one per category, up to 5 (PR-E preloads every slot)
  const ids = () => page.$$eval("#rot iframe", fs => fs.map(f => new URL(f.src || f.dataset.src).pathname.split("/").pop()));
  return { c, page, seen, told, other, ids };
}
const catOf = (cats, id) => cats.findIndex(([, v]) => v.some(x => x[0] === id));
const v = (id, short = 0) => [id, `Video ${id}`, short];
/* a bounded wait on what the test itself records (the stub players' requests), not on the clock: 50 ms steps to an 8 s deadline */
const until = async (get, what, tries = 160) => { for (let i = 0; i < tries; i++) { const got = get(); if (got) return got; await new Promise(r => setTimeout(r, 50)); } throw new Error("never came: " + what); };
const allSkeleton = page => page.$$eval("#rot .vid", vs => vs.every(v => v.dataset.state === "skeleton" && v.querySelector("iframe") && getComputedStyle(v.querySelector("iframe")).visibility === "hidden"));

await step("the embed asks for the JS API, for this page's origin only (enablejsapi=1, origin=)", async () => {
  const { c, page } = await open([["A", [v("aaaaaaaaaa1")]], ["B", [v("bbbbbbbbbb1")]], ["C", [v("cccccccccc1")]]], () => 0);
  const u = new URL(await page.$eval("#rot iframe", f => f.src));
  assert.equal(u.origin, YT, "still the no-cookie host");
  assert.equal(u.searchParams.get("enablejsapi"), "1");
  assert.equal(u.searchParams.get("origin"), new URL(BASE).origin);
  await c.close();
});

await step("a video that can't be embedded (150) is swapped for an unused one of the same category; the others stay", async () => {
  const cats = [["A", [v("aaaaaaaaaa1"), v("aaaaaaaaaa2", 1)]], ["B", [v("bbbbbbbbbb1"), v("bbbbbbbbbb2")]], ["C", [v("cccccccccc1"), v("cccccccccc2")]]];
  const first = new Map();                                              // the first id asked for in each category is dead
  const { c, page, ids, seen, told, other } = await open(cats, id => { const k = catOf(cats, id); if (!first.has(k)) first.set(k, id); return first.get(k) === id ? 150 : 0; });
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
  assert.equal(seen.length, 6, `3 initial + 3 same-category swaps: ${seen}`);
  assert.equal(await allSkeleton(page), true, "the swapped tiles stay skeleton until the replacement plays");
  await c.close();
});

await step("its category used up: another category's unused video takes the slot; nothing left: the other slot stays skeleton (no loop)", async () => {
  const cats = [["A", [v("aaaaaaaaaa1"), v("aaaaaaaaaa2")]], ["B", [v("bbbbbbbbbb1")]], ["C", [v("cccccccccc1")]]];
  const { c, page, ids, seen, told, other } = await open(cats, id => (id[0] === "a" ? 0 : 101));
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
  assert.equal(await allSkeleton(page), true, "the dead slots stay skeleton");
  await c.close();
});

await step("153 (no Referer) also stays skeleton, with no replacement", async () => {
  const cats = [["A", [v("aaaaaaaaaa1"), v("aaaaaaaaaa2")]], ["B", [v("bbbbbbbbbb1"), v("bbbbbbbbbb2")]], ["C", [v("cccccccccc1"), v("cccccccccc2")]]];
  const { c, page, ids, seen, told } = await open(cats, () => 153);
  const at0 = await ids();
  await until(() => told.length >= 3, "the 3 stubs reported 153");
  await page.waitForTimeout(500);                                       // keep: quiet window — the assert below proves 153 is never swapped
  assert.deepEqual(await ids(), at0, "a 153 video was swapped");
  assert.equal(seen.length, 3, `a replacement was requested: ${seen}`);
  assert.equal(await allSkeleton(page), true, "the 153 tiles stay skeleton");
  await c.close();
});

await step("8 categories, 5 slots (PR-E): all 5 are preloaded at mount; a dead one is swapped for its category's unused video", async () => {
  const cats = "abcdefgh".split("").map(x => [x.toUpperCase(), [v(x.repeat(10) + "1"), v(x.repeat(10) + "2")]]);
  const first = new Map();
  const { c, page, ids, seen, told } = await open(cats, id => { const k = catOf(cats, id); if (!first.has(k)) first.set(k, id); return first.get(k) === id ? 150 : 0; });
  const at0 = await ids();
  assert.equal(new Set(at0.map(id => catOf(cats, id))).size, 5, `5 slots, 5 categories: ${at0}`);
  assert.ok(await page.$$eval("#rot iframe", fs => fs.every(f => f.hasAttribute("src") && !f.hasAttribute("data-src"))), "all 5 slots have their src at mount");
  await until(() => first.size >= 5 && told.length >= 5, "all 5 slots load and report 150");
  await page.waitForFunction(dead => [...document.querySelectorAll("#rot iframe")].every(f => !dead.some(d => (f.src || f.dataset.src).includes("/embed/" + d))), [...first.values()], { timeout: 8000 });
  const now = await ids();
  assert.equal(new Set(now).size, 5, `no repeat across all 5: ${now} (asked ${seen})`);
  assert.deepEqual(now.map(id => catOf(cats, id)), at0.map(id => catOf(cats, id)), "each slot stays in its category");
  assert.equal(seen.length, 10, `5 initial + 5 same-category swaps: ${seen}`);
  assert.equal(await allSkeleton(page), true, "the swapped tiles stay skeleton until the replacements play");
  await c.close();
});

await step("5 categories of one video each: a dead slot stays skeleton; no replacement, no loop", async () => {
  const cats = "abcde".split("").map(x => [x.toUpperCase(), [v(x.repeat(10) + "1")]]);
  const { c, page, ids, seen, told } = await open(cats, (id, seen) => (seen.length ? 0 : 150));   // the first asked is dead
  const at0 = await ids();
  await until(() => told.length >= 1, "the first stub reported 150");
  await page.waitForTimeout(500);                                       // keep: quiet window — the asserts below prove the dead slot never loops
  assert.deepEqual(await ids(), at0, "the dead id stays; no loop");
  assert.equal(seen.length, 5, `a replacement was requested: ${seen}`);
  assert.equal(await page.$$eval("#rot .vid", (vs, dead) => vs.filter(v => v.querySelector("iframe").src.includes("/embed/" + dead)).every(v => v.dataset.state === "skeleton"), told[0]), true, "the dead slot stays skeleton");
  await c.close();
});

await b.close();
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log("all ok");
