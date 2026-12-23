// throwaway picture + measure job (bench branch only, never merged). node bench/shots.mjs list|cluck <root> <out> [<main root>]
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import net from "node:net";
import { launchBrowser } from "../tests/pw-browser.mjs";
import { serverUp } from "../tests/lib/boot.mjs";
const require = createRequire(resolve("tests/x.mjs"));
let pw; try { pw = require("playwright"); } catch { pw = require("playwright-core"); }
const [what, root0, out0, main0] = process.argv.slice(2), ROOT = resolve(root0), OUT = resolve(out0); mkdirSync(OUT, { recursive: true });
const TMP = join(OUT, "..", "tmp-" + what); const BANKS = join(TMP, "banks"); mkdirSync(BANKS, { recursive: true });
const freePort = () => new Promise(r => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
const servers = [];
async function serve(root) { const port = await freePort(); const s = spawn("python3", [join(root, "server/http_server/serve.py"), String(port)], { cwd: root, env: { ...process.env, STEM_BANKS: BANKS, STEM_TODAY: "2026-10-23", STEM_TRIES: join(TMP, `tries-${port}.json`), OPENROUTER_API_KEY: "", CLAUDE_API: "" }, stdio: "ignore" }); servers.push(s); const B = `http://localhost:${port}`; await serverUp(B); return B; }
const browser = await launchBrowser(pw, { args: ["--no-sandbox"], motion: what === "cluck" });
const raf = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const SIZES = [["390", { width: 390, height: 844 }, { hasTouch: true, isMobile: true }], ["1280", { width: 1280, height: 800 }, {}]];
let bad = 0; const step = async (n, f) => { try { await f(); } catch (e) { bad++; console.log("FAIL", n, String(e.message).slice(0, 700)); } };
const ob = () => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch {} };
const pxDiff = async (a, b) => { const h = await browser.newPage(); const r = await h.evaluate(async ([a, b]) => { const L = async s => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); return i; }; const A = await L(a), B = await L(b); if (A.width !== B.width || A.height !== B.height) return -1; const g = i => { const c = new OffscreenCanvas(i.width, i.height).getContext("2d"); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height).data; }; const P = g(A), Q = g(B); let n = 0; for (let i = 0; i < P.length; i += 4) if (P[i] !== Q[i] || P[i + 1] !== Q[i + 1] || P[i + 2] !== Q[i + 2]) n++; return n; }, [a.toString("base64"), b.toString("base64")]); await h.close(); return r; };
try {
if (what === "list") {
  const T = require(join(ROOT, "server/data/banks/BANK_PSY4.json")).problems.map(p => p.title).filter(Boolean).slice(0, 142); while (T.length < 142) T.push("Practice " + (T.length + 1));
  const codes = T.map((_, i) => i === 4 ? "PSY4_AA2" : "PSY4_" + String(i + 1).padStart(3, "0"));
  const WANT = ["Beliefs about groups", "A neighbor's claim", "The empty apartment", "Attitudes toward groups", "A flash card", "Public and private views", "The hiring joke", "At the bar", "A town meeting", "Helping in a crowd", "Dropped oranges", "Sorting with two keys", "Switching the keys", "Fast and slow pairings", "Quick and slow keys", "Faces and objects", "Naming a phone", "A quick judgment", "A shooting game", "A wallet at night", "A phone at the bus stop", "The camp tournament", "Fixing the water", "A trip abroad", "On an exchange", "Two teams and a budget", "Meeting after the tournament", "Movie night flop", "Why groups clash", "A shared river"]; WANT.forEach((t, i) => { T[i] = t; });
  writeFileSync(join(BANKS, "BANK_PSY4.json"), JSON.stringify({ v: 20261022, problems: codes.map((code, i) => ({ code, type: "num", answer: "2", title: T[i], body: [{ type: "text", md: "1 + 1" }] })) }));
  const rec = (x, done) => ({ v: 2, units: [{ x, done, hint: null, gen: 99 }], x, done, tries: [], hints: [] });
  const RECS = { [`s:${codes[0]}`]: rec(1, "correct"), [`s:${codes[1]}`]: rec(0, "correct"), [`s:${codes[2]}`]: rec(2, "out"), [`s:${codes[3]}`]: rec(0, "correct"), [`s:${codes[5]}`]: rec(1, "open") };
  const seed = p => p.evaluate(recs => new Promise((res, rej) => { const o = indexedDB.open("stem-stuff", 2); o.onupgradeneeded = () => { for (const n of ["bank", "done"]) if (!o.result.objectStoreNames.contains(n)) o.result.createObjectStore(n); }; o.onerror = () => rej(o.error); o.onsuccess = () => { const db = o.result, tx = db.transaction("done", "readwrite"), st = tx.objectStore("done"); for (const [k, v] of Object.entries(recs)) st.put(v, k); tx.oncomplete = () => { db.close(); res(); }; tx.onerror = () => rej(tx.error); }; }), RECS);
  const on = (p, c) => p.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), c, { timeout: 15000 });
  const boot = async (B, q, vp, o) => { const c = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: "block", ...o }); await c.addInitScript(ob); const p = await c.newPage(); const bank = () => p.waitForFunction(() => window.stemBank?.code === "BANK_PSY4" && !document.querySelector("#freeze").hidden && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), null, { timeout: 15000 }); await p.goto(`${B}/${q}#BANK_PSY4`); await bank(); await seed(p); await p.reload(); await bank(); await p.evaluate(c => { location.hash = "#" + c; }, codes[4]); await on(p, codes[4]); return [c, p]; };
  const still = async p => { await p.addStyleTag({ content: "*{animation:none!important;transition:none!important;caret-color:transparent!important} .cl,.cl-bar,.cl-x,#fab,.fab,#cluckBtn{visibility:hidden!important}" }); await p.evaluate(() => document.fonts.ready); await raf(p); await raf(p); };
  const openList = async p => { await p.click("#qlistBtn"); await p.waitForFunction(() => !document.querySelector("#qlist").hidden && document.documentElement.classList.contains("ql-open"), null, { timeout: 6000 }); await raf(p); await raf(p); };
  const B = await serve(ROOT), M = main0 ? await serve(resolve(main0)) : null;
  for (const [n, vp, o] of SIZES) {
    await step("list " + n, async () => {
      const [c, p] = await boot(B, "?ui=v7", vp, o); await openList(p); await p.waitForTimeout(500); await p.screenshot({ path: join(OUT, `list-${n}-screen.png`) }); await still(p);
      const box = await p.evaluate(() => { const q = document.querySelector("#qlist").getBoundingClientRect(), e = document.documentElement.classList.contains("dock-bottom") ? document.querySelector("#entry").getBoundingClientRect() : q; const y = Math.min(q.top, e.top); return { x: Math.min(q.left, e.left), y, width: Math.max(q.width, e.width), height: q.bottom - y }; });
      await p.screenshot({ path: join(OUT, `list-${n}-panel.png`), clip: box });
      const tops = () => p.evaluate(() => { const l = document.querySelector("#qlist"); return [...l.querySelectorAll("ol a")].filter(a => a.getClientRects().length).slice(0, 30).map(a => { const r = document.createRange(); r.selectNodeContents(a.querySelector(".qt")); return { words: +(r.getBoundingClientRect().top + l.scrollTop).toFixed(2), h: +a.getBoundingClientRect().height.toFixed(2) }; }); });
      const go = async i => { await p.evaluate(c => { location.hash = "#" + c; }, codes[i]); await on(p, codes[i]); if (await p.evaluate(() => document.querySelector("#qlist").hidden)) await openList(p); await still(p); return tops(); };
      const a = await go(1), b = await go(4), d = Math.max(...a.map((r, i) => Math.abs(r.words - b[i].words)));
      console.log(`AC1 mock 7 @${n}: ${a.length} rows, blue on 2 then on 5, words move ${d} px; heights ${[...new Set([...a, ...b].map(r => r.h))]}`); if (d > 0) { bad++; console.log("FAIL AC1 moved", JSON.stringify(a.map((r, i) => [r.words, b[i].words]))); }
      await c.close();
    });
    if (M) for (const [tag, q, open] of [["old look, list open", "", true], ["old look, list closed", "", false], ["new look, list closed", "?ui=v7", false]]) await step(tag + n, async () => {
      const shots = []; for (const base of [M, B]) { const [c, p] = await boot(base, q, vp, o); if (open) await openList(p); await still(p); shots.push(await p.screenshot()); await c.close(); }
      const d = await pxDiff(...shots); console.log(`same as main @${n}, ${tag}: ${d} different px`); if (d) { bad++; const t = tag.replace(/\W+/g, "-"); writeFileSync(join(OUT, `diff-${n}-${t}-main.png`), shots[0]); writeFileSync(join(OUT, `diff-${n}-${t}-new.png`), shots[1]); }
    });
  }
} else {
  const opts = ["Its speed grows by the same amount each second", "Its speed stays the same", "It falls the same distance each second", "Its acceleration grows"];
  writeFileSync(join(BANKS, "BANK_KIND1.json"), JSON.stringify({ v: 20261022, problems: [{ code: "CALC1_KD1", title: "Practice, Question 1", type: "mc", shuffle: false, body: [{ type: "text", md: "A ball drops from rest. Which is true?" }], correct: "a", choices: opts.map((md, i) => ({ id: "abcd"[i], md })), saccharine: { title: "Drop", key: "Tick: a", slip: { b: "Speed does not stay." } } }] }));
  const TXT = "Look at the speed, not at the place.\n\nThe ball starts at 0. Each second, gravity adds the same bit of speed: 9.8 m/s, then 9.8 m/s again. So the speed grows in equal steps.\n\nThe distance is different. A faster ball covers more metres in the next second, so the steps in distance get longer and longer.\n\nWhich of the four choices talks about equal steps of speed?";
  for (const [tag, root] of [["new", ROOT], ...(main0 ? [["main", resolve(main0)]] : [])]) { const B = await serve(root);
  for (const [n, vp, o] of SIZES) for (const red of [false, true]) await step(`${tag} ${n} ${red}`, async () => {
    const c = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: "block", reducedMotion: red ? "reduce" : "no-preference", ...o }); await c.addInitScript(ob); await c.addInitScript(() => { localStorage.setItem("stem-welcome-done-CALC1_KD1", "1"); });
    const p = await c.newPage(); p.on("pageerror", e => { bad++; console.log("PAGE ERROR", tag, n, e.message); });
    await c.addInitScript(TXT => { const f0 = window.fetch, enc = new TextEncoder(); window.fetch = (u, o) => { const s = String(u); if (!/(^|\/)(explain|chat)$/.test(s)) return f0(u, o); const chat = /chat$/.test(s), body = chat ? "Yes. It gains 9.8 m/s each second, so the steps are equal." : TXT; return new Promise(r => setTimeout(() => r(new Response(new ReadableStream({ start(k) { setTimeout(() => { k.enqueue(enc.encode(body)); k.close(); }, 900); } }), { status: 200, headers: { "content-type": "text/plain", "X-Cluck-Reveal": "0" } })), 100)); }; }, TXT);
    await p.goto(`${B}/?ui=v7#BANK_KIND1`); await p.waitForFunction(() => !document.getElementById("splash") && window.stemBank?.code && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
    await p.click('#q .opt[data-id="b"]'); await p.waitForFunction(() => { const b = document.querySelector("#mcGo"); return !!b && !b.hidden && !b.disabled && b.getClientRects().length > 0; }, null, { timeout: 5000 }); await p.click("#mcGo");
    await p.waitForFunction(() => window.__drill.state.tries.length > 0, null, { timeout: 5000 });
    await p.evaluate(() => { window.__m = []; const t0 = performance.now(); const tick = () => { const cl = document.querySelector("#cluck"), tx = cl?.querySelector("#clTabEP > .msg > .stg .stg-tx"), x = cl?.querySelector("#clTabEP > .msg .wtext"), r = cl?.getBoundingClientRect(); if (tx && x) __m.push({ t: Math.round(performance.now() - t0), y: +tx.getBoundingClientRect().top.toFixed(1), run: tx.classList.contains("stg-run"), says: tx.textContent, w: x.textContent.trim().length, caret: cl.querySelectorAll(".wcaret").length, st: cl.dataset.state || "", box: [r.x, r.y, r.width, r.height].map(Math.round).join() }); requestAnimationFrame(tick); }; tick(); });
    await p.evaluate(() => window.stemClOpen("explain", null));
    const pic = s => p.screenshot({ path: join(OUT, `cluck-${tag}-${n}${red ? "-reduced" : ""}-${s}.png`) });
    await p.waitForFunction(() => window.__m.length > 3, null, { timeout: 6000 }); await p.waitForFunction(() => !["moving"].includes(document.querySelector("#cluck").dataset.state)); if (!red) await pic("1-think");
    await p.waitForFunction(() => window.__m.at(-1).w > 100, null, { timeout: 9000 }); if (!red) await pic("2-words");
    await p.waitForFunction(() => { const x = document.querySelector("#clTabEP > .msg .wtext"); return /equal steps of speed\?/.test(x.textContent) && !x.classList.contains("wrun"); }, null, { timeout: 15000 }); await p.waitForTimeout(2100); await pic("3-end");
    const m = await p.evaluate(() => window.__m), iw = m.findIndex(f => f.w > 0), iq = m.findIndex(f => !f.run), rest = m.slice(m.findIndex(f => f.st !== "moving" && f.st !== "dragging")), y0 = rest[0].y;
    console.log(`mock 8 ${tag} @${n}${red ? " reduced" : ""}: quiet ${m[iq]?.t} ms, first word ${m[iw]?.t} ms, says "${m[iw]?.says}", caret frames ${m.filter(f => f.caret).length}/${m.length}, line moves ${Math.max(...rest.map(f => Math.abs(f.y - y0))).toFixed(1)} px, panel boxes ${[...new Set(rest.map(f => f.box))].length}${red ? `, words in first word frame ${m[iw]?.w}` : ""}`);
    const mv = rest.filter((f, i) => i && f.y !== rest[i - 1].y); if (mv.length) console.log("     line path", mv.slice(0, 14).map(f => `${f.t}:${f.y}:${f.st}:w${f.w}`).join(" "));
    if (!red) { const ta = p.locator("#cluck .cl-ft .ask textarea"); await ta.fill("So W is negative?".replace("So W is negative?", "So the steps are equal?")); await ta.press("Enter"); await p.waitForFunction(() => { const x = [...document.querySelectorAll("#clTabEP .cl-thread .wreply")].at(-1); return x && /steps are equal\./.test(x.textContent) && !document.querySelector("#cluck").classList.contains("wbusy") && !document.querySelector(".ag-fly"); }, null, { timeout: 12000 }); await p.waitForTimeout(400); await pic("4-ask"); }
    await c.close();
  }); }
}
} finally { await browser.close(); for (const s of servers) s.kill(); }
console.log(bad ? `${bad} BAD` : "bench all ok"); process.exit(bad ? 1 : 0);
