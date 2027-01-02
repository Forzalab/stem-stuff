// Cluck typing smoke (TQ-6033A8 + TQ-29B85E, ?ui=v7):
//   A. 120 chars/s independent of refresh rate: a 600-char chat reply's first -> last word takes 5.0 s (+-10%) at 60 Hz and at 120 Hz.
//   B. continuous gradient fade over the newest plain words while typing: 3 frames during a 600-char reply show opacity falling smoothly over
//      at least 3 words, continuous at word edges (the shared --w-fade ramp); formulas/tables whole and never faded; reduced motion = no fade.
//   node tests/cluck-type.smoke.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8923", BASE = `http://127.0.0.1:${PORT}`;
const CODE = "CALC1_TYPE1";
const R600 = "The gas expands and does work while heat flows in over one full cycle the net change in internal energy is zero so the heat added equals the work done by the gas along the path from the first state back to the start where the pressure and temperature return to their values before the cycle began. The gas expands and does work while heat flows in over one full cycle the net change in internal energy is zero so the heat added equals the work done by the gas along the path from the first state back to the start where the pressure and temperature return to their values before the cycle began. heat";
const norm = s => String(s || "").replace(/\s+/g, " ").trim();
assert.equal(R600.length, 600, "R600 is 600 characters");
const tmp = mkdtempSync(join(tmpdir(), "ctype-")), banks = join(tmp, "banks"); mkdirSync(banks);
writeFileSync(join(banks, "BANK_TYPE.json"), JSON.stringify({ v: 20261022, problems: [{
  code: CODE, title: "Cluck type", type: "mc", shuffle: false, body: [{ type: "text", md: "A gas cycle goes counterclockwise on a PV plot. Pick one." }], correct: "a",
  choices: ["one", "two", "three", "four"].map((md, i) => ({ id: "abcd"[i], md })), saccharine: { title: "Cluck type", key: "Tick: a", slip: { b: "Two is not one." } } }] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_TODAY: "2026-10-30", STEM_BANKS: banks, STEM_TRIES: join(tmp, "tries.json"), OPENROUTER_API_KEY: "", CLAUDE_API: "" }, stdio: "ignore" });
const kill = () => { try { srv.kill(); } catch { /* */ } };
process.on("exit", kill);
await serverUp(BASE);

let failures = 0;
async function step(name, fn) { try { await fn(); console.log("ok  ", name); } catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 1400)); } }
const browser = await launchBrowser(pw, { args: ["--no-sandbox"], motion: true });

async function openChat({ hz = 0, reducedMotion = "no-preference" } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion });
  await ctx.addInitScript(({ code, hz }) => {
    try {
      localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-ui", "v7"); localStorage.setItem("stem-voice", "off"); localStorage.setItem("stem-jev", "0");
      for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9");
      localStorage.setItem("stem-welcome-done-" + code, "1");
    } catch { /* */ }
    window.__s = [];
    window.fetch = ((f0) => (u, o) => {
      if (!/(^|\/)chat$/.test(String(u))) return f0(u, o);
      const body = window.__s.shift();
      if (typeof body !== "string") return f0(u, o);
      const enc = new TextEncoder();
      return Promise.resolve(new Response(new ReadableStream({ start(c) { c.enqueue(enc.encode(body)); c.close(); } }), { status: 200, headers: { "content-type": "text/plain" } }));
    })(window.fetch);
    if (hz) {   // deterministic refresh-rate cadence: the same clock, rAF delivered at hz (60 / 120)
      let id = 0; const timers = new Map();
      window.requestAnimationFrame = cb => { const i = ++id; const t = setTimeout(() => { timers.delete(i); cb(performance.now()); }, 1000 / hz); timers.set(i, t); return i; };
      window.cancelAnimationFrame = i => { const t = timers.get(i); if (t) { clearTimeout(t); timers.delete(i); } };
    }
  }, { code: CODE, hz });
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(`${BASE}/?ui=v7#BANK_TYPE`);
  await page.waitForFunction(() => !document.getElementById("splash") && document.documentElement.classList.contains("ui-v7") && !!(window.stemBank && window.stemBank.code), null, { timeout: 15000 });
  await page.locator("#cluckBtn").tap();
  await page.waitForFunction(() => window.stemCluckOpen() && document.getElementById("cluck").dataset.state === "peek", null, { timeout: 8000 });
  await page.waitForFunction(() => { const ta = document.querySelector("#cluck .cl-ft .ask textarea"); return ta && !ta.disabled; }, null, { timeout: 8000 });
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  return { ctx, page };
}
const send = async (page, reply) => {
  await page.evaluate(r => { window.__s = [r]; }, reply);
  const ta = page.locator("#cluck .cl-ft .ask textarea");
  await ta.fill("Why is the work negative?"); await ta.press("Enter");
};

try {
  // ---- A. TQ-6033A8: 600-char reply first -> last word = 5.0 s (+-10%) at 60 Hz and 120 Hz ----
  for (const hz of [60, 120]) {
    let pageRef, ctxRef;
    const res = await (async () => {
      const { ctx, page } = await openChat({ hz }); pageRef = page; ctxRef = ctx;
      await send(page, R600);
      return await page.evaluate(async (exp) => {
        const clean = s => String(s || "").replace(/\s+/g, " ").trim();
        const lastW = () => [...document.querySelectorAll("#clTabEP .cl-thread > .msg:not(.me) .wtext.wreply")].at(-1);
        let first = null, full = null;
        await new Promise(resolve => {
          const iv = setInterval(() => {
            const w = lastW(); if (!w) return;
            const t = clean(w.textContent);
            if (first == null && t.length > 0) first = performance.now();
            if (full == null && t === exp) { full = performance.now(); clearInterval(iv); resolve(); }
          }, 4);
        });
        return { first, full, secs: (full - first) / 1000 };
      }, norm(R600));
    })();
    await ctxRef.close();
    console.log(`     ${hz} Hz: first->last ${res.secs.toFixed(3)} s`);
    await step(`${hz} Hz: 600-char reply first to last word takes 5.0 s (+-10%)`, async () => {
      assert.ok(res.secs >= 4.5 && res.secs <= 5.5, `at ${hz} Hz first->last = ${res.secs.toFixed(3)} s (want 4.5-5.5; 120 chars/s)`);
    });
  }

  // ---- B. TQ-29B85E: continuous gradient fade over >=3 newest plain words, 3 snapshots during typing ----
  {
    const { ctx, page } = await openChat();
    await send(page, R600);
    const snaps = await page.evaluate(async (exp) => {
      const clean = s => String(s || "").replace(/\s+/g, " ").trim();
      const lastW = () => [...document.querySelectorAll("#clTabEP .cl-thread > .msg:not(.me) .wtext.wreply")].at(-1);
      const take = () => {
        const w = lastW(); if (!w) return null;
        const softEls = [...w.querySelectorAll(".wsoft")], mcs = softEls[0] && getComputedStyle(softEls[0]);
        const soft = softEls.map(e => ({ text: e.textContent, a0: parseFloat(e.style.getPropertyValue("--w0")), a1: parseFloat(e.style.getPropertyValue("--w1")) }));
        const pr = document.createElement("span"); pr.style.cssText = "position:absolute;visibility:hidden;display:block;width:var(--w-fade)"; w.appendChild(pr);
        const fadePx = pr.getBoundingClientRect().width; pr.remove();
        return { len: clean(w.textContent).length, soft, text: clean(w.textContent),
          mask: mcs ? (mcs.maskImage || mcs.webkitMaskImage || "") : "", fadeRaw: getComputedStyle(w).getPropertyValue("--w-fade").trim(), fadePx };
      };
      const ths = [160, 320, 480], out = [];
      await new Promise(resolve => {
        const iv = setInterval(() => {
          const w = lastW(); if (!w) return;
          const len = clean(w.textContent).length;
          if (out.length < ths.length && len >= ths[out.length]) out.push({ threshold: ths[out.length], ...take() });
          if (out.length >= ths.length) { clearInterval(iv); resolve(); }
        }, 4);
      });
      return { out, final: await new Promise(res => { const iv = setInterval(() => { const w = lastW(); if (w && clean(w.textContent) === exp) { clearInterval(iv); res(take()); } }, 20); }) };
    }, norm(R600));
    await ctx.close();
    for (const s of snaps.out) console.log(`     fade @len ${s.len}: soft=${s.soft.length} ${JSON.stringify(s.soft.slice(-4))}`);
    await step("fade: 3 frozen frames show a continuous gradient falling over at least 3 newest words", async () => {
      assert.equal(snaps.out.length, 3, "3 snapshots");
      for (const s of snaps.out) {
        assert.ok(s.soft.length >= 3, `len ${s.len}: soft words ${s.soft.length} < 3`);
        const last = s.soft.slice(-4);
        // newest word right edge ~ 0.25; opacity rises toward older words (no hard step: adjacent edge alphas equal)
        assert.ok(Math.abs(s.soft[s.soft.length - 1].a1 - 0.25) < 0.06, `newest right alpha ${s.soft[s.soft.length - 1].a1} (want ~0.25)`);
        for (let i = s.soft.length - 3; i + 1 < s.soft.length; i++) {
          const a = s.soft[i], b = s.soft[i + 1];
          assert.ok(Math.abs(a.a1 - b.a0) < 0.02, `word edge step: ${a.text} right ${a.a1.toFixed(3)} != ${b.text} left ${b.a0.toFixed(3)}`);
          const avg = x => (x.a0 + x.a1) / 2;
          assert.ok(avg(a) > avg(b) + 0.01, `opacity not falling toward newest: ${a.text} ${avg(a).toFixed(3)} vs ${b.text} ${avg(b).toFixed(3)}`);
        }
        assert.ok(Math.abs(s.soft[0].a0 - 1) < 0.05 || s.soft[0].a0 > s.soft[1].a0, "older edge of ramp approaches opaque");
        assert.ok(s.soft.every(x => Number.isFinite(x.a0) && Number.isFinite(x.a1) && x.a1 >= 0.24 && x.a0 <= 1.001), "alpha bounds");
      }
    });
    await step("fade CSS draws: .wsoft mask-image has a gradient and --w-fade resolves to a length (red if the CSS rule is dropped)", async () => {
      assert.equal(snaps.out.length, 3, "3 snapshots");
      for (const s of snaps.out) {
        assert.ok(/^[0-9.]+(em|rem|px)$/.test(s.fadeRaw), `len ${s.len}: --w-fade resolves from CSS (got ${JSON.stringify(s.fadeRaw)})`);
        assert.ok(s.fadePx > 8, `len ${s.len}: --w-fade yields a positive pixel length (${s.fadeRaw} -> ${s.fadePx}px)`);
        assert.ok(/linear-gradient/.test(s.mask), `len ${s.len}: .wsoft mask-image draws a gradient (got ${JSON.stringify(s.mask)})`);
      }
    });
    await step("fade: at reply end no fade spans remain", async () => assert.equal(snaps.final?.soft.length || 0, 0, "final soft count 0"));
    await step("no page errors", async () => assert.deepEqual(page.errs, [], "page errors: " + page.errs.join("; ")));
  }

  // ---- B2. formulas/figures/tables appear whole and never faded ----
  {
    const { ctx, page } = await openChat();
    const reply = "Inline $E = mc^2$ stays whole.\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\nAfter the table the newest words keep arriving softly to finish the reply.";
    await send(page, reply);
    const r = await page.evaluate(async () => {
      const clean = s => String(s || "").replace(/\s+/g, " ").trim();
      const lastW = () => [...document.querySelectorAll("#clTabEP .cl-thread > .msg:not(.me) .wtext.wreply")].at(-1);
      // frozen mid-typing frame: the tail is still typing and the fade spans should be active
      const snap = await new Promise(resolve => {
        const iv = setInterval(() => {
          const w = lastW(); if (!w) return;
          const t = clean(w.textContent);
          if (/After the table/.test(t) && !/finish the reply/.test(t)) {
            clearInterval(iv);
            const soft = [...w.querySelectorAll(".wsoft")];
            resolve({ len: t.length, katex: w.querySelectorAll(".katex").length, wtbl: w.querySelectorAll(".wtbl").length,
              soft: soft.length, softInKatex: w.querySelectorAll(".katex .wsoft").length, softInTbl: w.querySelectorAll(".wtbl .wsoft").length,
              softAround: soft.filter(e => e.querySelector(".katex,.wtbl") || e.closest(".katex,.wtbl")).length,
              katexMask: w.querySelector(".katex") ? getComputedStyle(w.querySelector(".katex")).maskImage : null,
              tblMask: w.querySelector(".wtbl") ? getComputedStyle(w.querySelector(".wtbl")).maskImage : null,
              text: t.slice(0, 160) });
          }
        }, 2);
      });
      return snap;
    });
    await ctx.close();
    await step("formula + table render whole and are never faded (mid-typing snapshot)", async () => {
      assert.equal(r.katex, 1, "one KaTeX formula rendered: " + JSON.stringify(r));
      assert.equal(r.wtbl, 1, "one table rendered: " + JSON.stringify(r));
      assert.ok(r.soft >= 3, "fade active on the trailing plain words: " + JSON.stringify(r));
      assert.equal(r.softInKatex + r.softInTbl + r.softAround, 0, "no fade span inside/around formula or table: " + JSON.stringify(r));
      assert.ok(r.katexMask === "none" || r.katexMask == null, "formula unfaded: " + r.katexMask);
      assert.ok(r.tblMask === "none" || r.tblMask == null, "table unfaded: " + r.tblMask);
    });
  }

  // ---- B3. reduced motion = no fade; text whole ----
  {
    const { ctx, page } = await openChat({ reducedMotion: "reduce" });
    const t0 = Date.now();
    await send(page, R600);
    const r = await page.evaluate(async (exp) => {
      const clean = s => String(s || "").replace(/\s+/g, " ").trim();
      const lastW = () => [...document.querySelectorAll("#clTabEP .cl-thread > .msg:not(.me) .wtext.wreply")].at(-1);
      await new Promise(resolve => { const iv = setInterval(() => { const w = lastW(); if (w && clean(w.textContent) === exp) { clearInterval(iv); resolve(); } }, 5); });
      const w = lastW();
      return { soft: w.querySelectorAll(".wsoft").length, len: clean(w.textContent).length };
    }, norm(R600));
    const ms = Date.now() - t0;
    await ctx.close();
    console.log(`     reduced motion: ${ms} ms, soft=${r.soft}, len=${r.len}`);
    await step("reduced motion: reply is whole, no fade spans", async () => {
      assert.equal(r.soft, 0, "reduced motion must not create fade spans");
      assert.equal(r.len, 600, "full 600 chars shown");
      assert.ok(ms < 2500, `reduced motion reply took ${ms} ms (want whole immediately, <2.5 s)`);
    });
  }
} finally {
  await browser.close().catch(() => {});
  kill();
}
console.log(failures ? `${failures} FAIL` : "all ok");
process.exit(failures ? 1 : 0);
