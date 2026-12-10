// preview-shots.mjs: pre-merge visual evidence of a LOCAL build (ship.yml mode=demo shoots locally on the runner;
// CLAUDE.md gate amendment Dec 6: no agent browser on any *.vercel.app host - one cold load = 257 CDN requests).
//   node tools/operations/preview-shots.mjs <url> <outdir> [--expect-sha <sha>]
// <url> must be loopback (http://127.0.0.1:<port> served by server/http_server/serve.py); any *.vercel.app or other
// remote host is refused before any request. The Vercel bypass secret is no longer needed (a local server has no
// login wall); if set it is still sent, harmlessly.
// 1. GET <url>/version.json; with --expect-sha it must start with / be a prefix of that sha, else exit 1 (the deploy is not the ref).
// 2. Shots into <outdir>: 390 (dsf 2), 1440, 1920x1080 of home + an MC item (#CSCI26_N4C); desktop also the welcome ladder, answered
//    through its 4 answers (pick, fill, why, typed answer).
//    Tony Nov 28 scenes (#778), all three viewports: pick-all tiles with verdict marks (hard mode, CSCI26_A8F: one wrong + one right tick, long answers),
//    text MC verdict marks (N4C: tries until one is right, so a wrong and a right mark show), the Cluck ask bar locked / ready / typing (/explain and /chat
//    stubbed, no spend), the "Ready when you are" row toast (the one stemToast API, the same call the engine makes) and the real welcome ladder card on home.
//    PR #804 (brainrot dock): one desktop pair 1280 + 1440, sugar on + a saccharine item (CSCI26_CPA), the docked #rot with its tiles; the players may stay skeletons.
// 3. <outdir>/numbers.json: MC letter/first-line alignment (tests/lib/mc-ink.mjs measureTiles) per viewport, best effort.
// Any failed shot exits 1: a missing screenshot is missing evidence, not a partial pass.
// Pure parts (demoUrl, shaOk) and openBrainrotDock (the brainrot pair's setup) are exported; smoke: tests/preview-shots.test.mjs. The secret is never printed.
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// The preview URL ship.sh printed ("demo ready: <url>" / "demo building (...): <url>"); the last one wins.
export function demoUrl(log) {
  const m = [...String(log).matchAll(/demo (?:ready|building[^:\n]*): (https:\/\/[a-z0-9.-]+\.vercel\.app)/g)];
  return m.length ? m[m.length - 1][1] : "";
}
// version.json sha is the short sha; the expected one may be full. Prefix either way, never empty.
export function shaOk(deployed, expected) {
  const a = String(deployed || "").trim().toLowerCase(), b = String(expected || "").trim().toLowerCase();
  return a.length >= 7 && b.length >= 7 && (b.startsWith(a) || a.startsWith(b));
}

const VIEWS = [
  { name: "390", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, desktop: false },
  { name: "1440", viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, desktop: true },
  { name: "1920", viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, desktop: true },
];
const MC = "CSCI26_N4C";
const ROT = "CSCI26_CPA";   // sugar item with a saccharine key (brainrot shows only there; BANK_CSIND ships on every demo)
/* Open the brainrot pair's question: sugar (the caller sets the cookie before load), a saccharine item, desktop side layout.
   The dock is mounted when its 8 tiles exist; their players may still be skeletons (no YouTube wait). */
export async function openBrainrotDock(p, base) {
  await p.goto(base + "/#" + ROT, { waitUntil: "load" });
  await p.waitForFunction(() => !document.querySelector("#splash"), null, { timeout: 20000 });
  await p.waitForFunction(h => document.querySelector("#pcode")?.textContent === h, ROT, { timeout: 20000 });
  await p.waitForSelector("#rot.docked:not([hidden]):not(.parked)", { timeout: 20000 });
  await p.waitForFunction(() => document.querySelectorAll("#rot.docked .duo .vid").length >= 4, null, { timeout: 20000 });
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(800);
}

async function main() {
  const args = process.argv.slice(2), pos = [];
  let expect = "";
  for (let i = 0; i < args.length; i++) { if (args[i] === "--expect-sha") expect = args[++i] || ""; else pos.push(args[i]); }
  const [base0, out] = pos;
  if (!base0 || !out) { console.error("usage: preview-shots.mjs <url> <outdir> [--expect-sha <sha>]"); process.exit(2); }
  const base = base0.replace(/\/$/, ""), secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET || "";
  // Local-only guard (VERCEL-CUT): refuse every remote host before any request, *.vercel.app first. A routine
  // screenshot run must deliver 0 requests to the Vercel team; the post-deploy live check is prod-smoke.mjs (fetch-only).
  let host = "";
  try { host = new URL(base).hostname.toLowerCase(); } catch { /* handled below as not loopback */ }
  const loopback = host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]" || host === "0.0.0.0";
  if (!loopback) { console.error(`preview-shots: refusing non-loopback base ${base0} (host ${host || "?"}) - serve the PR head locally (python3 server/http_server/serve.py <port>) and shoot http://127.0.0.1:<port>; *.vercel.app browsing is retired`); process.exit(1); }
  mkdirSync(out, { recursive: true });
  const headers = secret ? { "x-vercel-protection-bypass": secret, "x-vercel-set-bypass-cookie": "true" } : {};

  const r = await fetch(base + "/version.json?t=" + Date.now(), { headers: { ...(secret ? { "x-vercel-protection-bypass": secret } : {}), "Cache-Control": "no-cache" } });
  const body = await r.text();
  let v = {}; try { v = JSON.parse(body); } catch { /* not JSON: a local serve.py without a stamped version.json */ }
  // A stamped version.json (ship.yml demo writes one for the ref it serves) must MATCH. A plain local serve.py has
  // none: proceed as UNCHECKED-LOCAL - the checkout the caller served is the evidence, recorded in sha-check.txt.
  if (!r.ok || !v.sha) {
    const line = `deployed <none> expected ${expect || "-"}: UNCHECKED-LOCAL (no version.json sha on this local server)`;
    writeFileSync(join(out, "sha-check.txt"), line + "\n"); console.log("sha check: " + line);
  } else {
    const verdict = expect ? (shaOk(v.sha, expect) ? "MATCH" : "MISMATCH") : "UNCHECKED";
    const line = `deployed ${v.sha} (${v.pr || "?"}) expected ${expect || "-"}: ${verdict}`;
    writeFileSync(join(out, "sha-check.txt"), line + "\n"); console.log("sha check: " + line);
    if (verdict === "MISMATCH") { console.error(`::error::preview-shots: the local server serves ${v.sha}, not the requested ${expect}`); process.exit(1); }
  }

  const require = createRequire(import.meta.url), here = dirname(fileURLToPath(import.meta.url));
  let pw; try { pw = require(join(here, "../../tests/node_modules/playwright")); } catch { pw = require("playwright"); }
  let measureTiles = null; try { ({ measureTiles } = await import(pathToFileURL(join(here, "../../tests/lib/mc-ink.mjs")).href)); } catch { /* optional */ }
  // serviceWorkers:"block" on every context below: screenshots never need the precache install (measured cold
  // load 257 requests with it, ~91 without; the SW-enabled offline/update tests stay in the .pw suites).
  const browser = await pw.chromium.launch({ args: ["--no-sandbox"] });
  const numbers = {}, fails = [];
  try {
    for (const V of VIEWS) {
      const ctx = await browser.newContext({ viewport: V.viewport, deviceScaleFactor: V.deviceScaleFactor, extraHTTPHeaders: headers, serviceWorkers: "block" });
      await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off");
        for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-ui", "v7"); } catch { /* */ } });
      const p = await ctx.newPage();
      const shot = async (what, fn) => {
        try { await fn(); await p.screenshot({ path: join(out, `${V.name}-${what}.png`) }); console.log("shot", V.name, what); return true; }
        catch (e) { fails.push(`${V.name}-${what}: ${e.message.split("\n")[0]}`); console.error("shot FAILED", V.name, what, e.message.split("\n")[0]); return false; }
      };
      await shot("home", async () => {
        await p.goto(base + "/", { waitUntil: "load" });
        await p.waitForFunction(() => !document.querySelector("#splash"), null, { timeout: 20000 }); await p.waitForTimeout(800);
      });
      const mcOk = await shot("mc-" + MC, async () => {
        await p.goto(base + "/#" + MC, { waitUntil: "load" });   // a bare #CODE opens the item (app.js fromHash); no bank route first
        await p.waitForFunction(() => !document.querySelector("#splash"), null, { timeout: 20000 });
        await p.waitForFunction(h => document.querySelector("#pcode")?.textContent === h, MC, { timeout: 20000 });
        await p.waitForSelector("#q .choices .opt", { timeout: 20000 });
        await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(800);
      });
      if (measureTiles && mcOk) { try { numbers[V.name] = await measureTiles(p); } catch (e) { numbers[V.name] = { error: e.message.split("\n")[0] }; } }
      if (V.desktop) await shot("welcome-ladder", async () => {
        await p.goto(base + "/client/labs/welcome-lab.html", { waitUntil: "load" });
        await p.evaluate(() => window.lab && window.lab());
        await p.waitForSelector('.rp-step[data-id="formula"][data-state="active"]', { timeout: 10000 });
        await p.click('.rp-step[data-id="formula"] .rp-val-opts .rp-chip[data-v="a"]');                                   // the right formula
        await p.click('.rp-step[data-id="plug"][data-state="active"] .rp-val-opts .rp-chip[data-v="×"]');                  // the right operator; the why keeps the step open
        await p.click('.rp-step[data-id="plug"] .rp-why .rp-chip[data-why="0"]');                                         // its why
        await p.fill('.rp-step[data-id="answer"][data-state="active"] .rp-in', "6");                                      // the typed answer
        await p.click('.rp-step[data-id="answer"] .rp-check');
        await p.waitForFunction(() => [...document.querySelectorAll(".rp-step")].every(s => s.dataset.state === "done"), null, { timeout: 10000 });
        await p.waitForTimeout(400);
      });
      if (V.name !== "1920") {   // FIG-DRAW-IN focus pull (cluck-draw-focus): a Cluck reply's live figure frozen at points of its draw (labs/draw-focus-lab.html ?at=<ms>)
        for (const t of [500, 1500, 2600, 4000]) {
          const what = "draw-focus-" + t;
          try { await p.goto(base + "/client/labs/draw-focus-lab.html?at=" + t, { waitUntil: "load" }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(1200);
            await p.screenshot({ path: join(out, `${V.name}-${what}.png`), fullPage: true }); console.log("shot", V.name, what); }
          catch (e) { fails.push(`${V.name}-${what}: ${e.message.split("\n")[0]}`); console.error("shot FAILED", V.name, what, e.message.split("\n")[0]); }
        }
      }
      await ctx.close();
      // ---- #778 scenes (Tony Nov 28): a fresh context per scene, so no state leaks between them ----
      const fresh = async (diet = false) => {
        const c = await browser.newContext({ viewport: V.viewport, deviceScaleFactor: V.deviceScaleFactor, extraHTTPHeaders: headers, serviceWorkers: "block" });
        await c.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off");
          for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-ui", "v7"); } catch { /* */ } });
        if (diet) await c.addCookies([{ name: "stem-mode", value: "diet", url: base }, { name: "stem-mode-v", value: "2", url: base }]);   // hard mode: pick-all is not split into True / False rows
        const q = await c.newPage();
        await q.route("**/explain", r => r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "POOF! A short canned reply for the shot.\n" }));
        await q.route("**/chat", r => r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "Quack. A canned reply for the shot.\n" }));
        return { c, q };
      };
      const open = async (q, code, sel = "#q .choices .opt") => {
        await q.goto(base + "/#" + code, { waitUntil: "load" });
        await q.waitForFunction(() => !document.querySelector("#splash"), null, { timeout: 20000 });
        await q.waitForFunction(h => document.querySelector("#pcode")?.textContent === h, code, { timeout: 20000 });
        await q.waitForSelector(sel, { timeout: 20000 }); await q.evaluate(() => document.fonts.ready); await q.waitForTimeout(800);
      };
      const hideBanner = q => q.evaluate(() => { for (const e of document.querySelectorAll("body *")) if (e.children.length === 0 && /Ready when you are/.test(e.textContent)) { let b = e; while (b && getComputedStyle(b).position !== "fixed") b = b.parentElement; if (b) b.style.visibility = "hidden"; } });
      const centre = q => q.evaluate(() => document.querySelector("#q .choices")?.scrollIntoView({ block: "center" }));
      const byText = (q, src) => q.evaluateHandle(s => [...document.querySelectorAll("#q .opt")].find(o => new RegExp(s, "i").test(o.querySelector(".txt")?.textContent || "")), src);
      const scene = async (what, diet, fn) => {
        const { c, q } = await fresh(diet);
        try { await fn(q); await q.screenshot({ path: join(out, `${V.name}-${what}.png`) }); console.log("shot", V.name, what); }
        catch (e) { fails.push(`${V.name}-${what}: ${e.message.split("\n")[0]}`); console.error("shot FAILED", V.name, what, e.message.split("\n")[0]); }
        finally { await c.close(); }
      };
      // pick-all with long answers: tick the true 16-values one (right) and the binomial one (wrong), Check -> the tick / cross marks
      await scene("pickall-verdict", true, async q => {
        await open(q, "CSCI26_A8F");
        await (await byText(q, "16 possible values")).asElement().click();
        await (await byText(q, "binom")).asElement().click();
        await q.click("#mcGo"); await q.waitForSelector("#q .opt.wrong, #q .opt.right, #q .opt.kept", { timeout: 15000 }); await q.waitForTimeout(1400);
        await hideBanner(q); await centre(q); await q.waitForTimeout(300);
      });
      // single-choice text tiles: try the options one by one (waiting out the retry timer) until one is right, so a wrong and a right mark are both on the card
      await scene("mc-verdict", false, async q => {
        await open(q, MC);
        const n = await q.$$eval("#q .opt", os => os.length);
        for (let i = 0; i < Math.min(n, 4); i++) {
          await q.waitForFunction(() => { const b = document.querySelector("#mcGo"); return (b && !b.disabled) || document.querySelector("#q .opt.right") || document.querySelector("#q .opt:not(:disabled):not(.wrong)"); }, null, { timeout: 20000 }).catch(() => {});
          if (await q.$("#q .opt.right")) break;
          const o = (await q.$$("#q .opt:not(:disabled):not(.wrong)"))[0]; if (!o) break;
          await o.click(); await q.waitForFunction(() => !document.querySelector("#mcGo")?.disabled, null, { timeout: 5000 }).catch(() => {});
          await q.click("#mcGo"); await q.waitForTimeout(1800);
        }
        await hideBanner(q); await centre(q); await q.waitForTimeout(300);
      });
      // the Cluck ask bar in its three states (phone: through the Ask Cluck button, the sheet)
      const askOpen = async (q, tried = false) => {
        for (let k = 0; ; k++) {   /* up to 3 opens: the sheet can miss one while a try's reply is still streaming in */
          if (k && !V.desktop) {   /* a retry must really re-open: close first (Escape + cluck.js's own close), let the sheet go, then open again */
            await q.keyboard.press("Escape");
            await q.evaluate(() => { if (typeof window.stemCluckClose === "function") window.stemCluckClose(); });
            await q.waitForTimeout(400);
          }
          if (tried) {
            // after a try, every width opens like a student; L2: a side (desktop) layout hides #cluckBtn -> stemCluckAsk.enter() (the press's own action)
            if (await q.evaluate(() => document.documentElement.classList.contains("side"))) await q.evaluate(() => window.stemCluckAsk.enter()); else await q.click("#cluckBtn", { force: true });
          } else if (!V.desktop) await q.evaluate(() => window.stemClOpen("explain", null));   // phone, no try yet: the sheet, as the Ask Cluck button opens it
          try { await q.waitForSelector("#cluck .cl-fi .ask", { state: "visible", timeout: 15000 }); break; } catch (e) { if (k >= 2) throw e; await q.waitForTimeout(1500); }
        }
        await q.waitForTimeout(700);
      };
      // The scenes run on the HOME question: N4C has no Cluck on the deploy ("404: Cluck not found"). One graded wrong try (a typed value, else the first choice) unlocks the bar.
      const home = async q => { await q.goto(base + (process.env.PREVIEW_HOME || "/"), { waitUntil: "load" });   /* PREVIEW_HOME=/#CODE: a local run (no Exam 4 front bank) */ await q.waitForFunction(() => !document.querySelector("#splash"), null, { timeout: 20000 });
        await q.waitForSelector("#q", { timeout: 20000 }); await q.evaluate(() => document.fonts.ready); await q.waitForTimeout(1000);
        // the home question is a ladder item (no answer box): hop with Next to the first one that has a typed box or choices, where a graded try is possible
        for (let i = 0; i < 6 && !(await q.$("#ans, #q .opt")); i++) { await q.click("#qnext"); await q.waitForTimeout(1500); }
        await q.waitForSelector("#ans, #q .opt", { timeout: 10000 }); await q.waitForTimeout(500); };
      const oneTry = async q => {
        if (await q.$("#ans")) { await q.click("#ans"); await q.keyboard.type("7"); await q.keyboard.press("Enter"); } else { await (await q.$$("#q .opt"))[0].click(); await q.click("#mcGo"); }   // typed like a student (the key events the grader waits for)
        await q.waitForTimeout(3500);   // let the try settle: the reply render clears and refills the footer, so askOpen must not land mid-stream
      };
      const unlocked = async q => { await q.waitForFunction(() => { const f = document.querySelector("#cluck .cl-fi .ask"), t = f && f.querySelector("textarea"); return !!t && !t.disabled && !f.classList.contains("locked") && !f.classList.contains("opening") && !f.classList.contains("sweep"); }, null, { timeout: 12000 }); await q.waitForTimeout(700); };
      await scene("ask-locked", false, async q => { await home(q); await hideBanner(q); await askOpen(q); });
      await scene("ask-ready", false, async q => { await home(q); await oneTry(q); await hideBanner(q); await askOpen(q, true); await unlocked(q); });
      await scene("ask-typing", false, async q => {
        await home(q); await oneTry(q); await hideBanner(q); await askOpen(q, true); await unlocked(q);
        await q.fill("#cluck .ask textarea", "why is the first one wrong, and what should I try next?"); await q.waitForTimeout(400);
      });
      // the row toast, shown through the one toast API (the same call the engine makes)
      await scene("toast-ready", false, async q => {
        await open(q, MC); await hideBanner(q);
        await q.evaluate(() => { window.stemToast.clear(); window.stemToast.show({ row: true, duck: "start", text: "Ready when you are", sub: "Take your time. I am right here.", bar: false, ms: 60000, at: () => document.querySelector("#q") }); });
        await q.waitForSelector(".stoast.on", { timeout: 8000 }); await q.waitForTimeout(900);
      });
      // the welcome ladder card as the app draws it on home (ladder-v7: soft shadow, no ring; the answered lab scene above is the stepper)
      await scene("ladder-card", false, async q => {
        await q.goto(base + "/", { waitUntil: "load" });
        await q.waitForFunction(() => !document.querySelector("#splash"), null, { timeout: 20000 });
        await q.waitForSelector("section.wl .rp-chip, .rp .rp-chip", { timeout: 20000 }); await q.waitForTimeout(800);
        await q.evaluate(() => document.querySelector("section.wl, .rp")?.scrollIntoView({ block: "center" })); await q.waitForTimeout(300);
      });
      // the welcome item under html.ui-v7 (the lab twin welcome-v7-lab.html, the app's card look): fresh, then answered through its 4 answers
      const wl = async q => { await q.goto(base + "/client/labs/welcome-v7-lab.html", { waitUntil: "load" }); await q.evaluate(() => window.lab && window.lab());
        await q.waitForSelector('.rp-step[data-id="formula"][data-state="active"]', { timeout: 10000 }); await q.waitForTimeout(500); };
      await scene("welcome-v7-lab", false, wl);
      await scene("welcome-v7-lab-done", false, async q => {
        await wl(q);
        await q.click('.rp-step[data-id="formula"] .rp-val-opts .rp-chip[data-v="a"]');
        await q.click('.rp-step[data-id="plug"][data-state="active"] .rp-val-opts .rp-chip[data-v="×"]');
        await q.click('.rp-step[data-id="plug"] .rp-why .rp-chip[data-why="0"]');
        await q.fill('.rp-step[data-id="answer"][data-state="active"] .rp-in', "6");
        await q.click('.rp-step[data-id="answer"] .rp-check');
        await q.waitForFunction(() => [...document.querySelectorAll(".rp-step")].every(s => s.dataset.state === "done"), null, { timeout: 10000 }); await q.waitForTimeout(400);
      });
    }
  // ---- brainrot dock (PR #804): ONE desktop pair, sugar on + a saccharine item; the players may still be skeletons ----
  for (const V of [
    { name: "1280", viewport: { width: 1280, height: 800 } },
    { name: "1440", viewport: { width: 1440, height: 900 } },
  ]) {
    const ctx = await browser.newContext({ viewport: V.viewport, deviceScaleFactor: 1, extraHTTPHeaders: headers, serviceWorkers: "block" });
    try {
      await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off");
        for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-ui", "v7"); } catch { /* */ } });
      await ctx.addCookies([{ name: "stem-mode", value: "", url: base }, { name: "stem-mode-v", value: "2", url: base }]);   // sugar (mode.mjs) before the first request
      const p = await ctx.newPage();
      await openBrainrotDock(p, base);
      await p.screenshot({ path: join(out, `${V.name}-brainrot-dock.png`) });
      console.log("shot", V.name, "brainrot-dock");
    } catch (e) {
      fails.push(`${V.name}-brainrot-dock: ${e.message.split("\n")[0]}`);
      console.error("shot FAILED", V.name, "brainrot-dock", e.message.split("\n")[0]);
    } finally { await ctx.close(); }
  }
  } finally { await browser.close(); }
  writeFileSync(join(out, "numbers.json"), JSON.stringify({ sha: v.sha, numbers, fails }, null, 1));
  if (fails.length) { console.error(`preview-shots: ${fails.length} shot(s) failed (see above); the rest are in ${out}`); process.exit(1); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(e => { console.error("preview-shots:", e.message); process.exit(1); });
