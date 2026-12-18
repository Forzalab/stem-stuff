// PR #881 before/after evidence shoot (ui-v7 ON).
// Fresh local serve.py per repo + synthetic BANK_LONG/BANK_SHORT + /explain stubbed in the page.
// Usage: node evidence/pr881/shoot.mjs --before <main-worktree> --after <head-worktree> --out evidence/pr881
// Needs Playwright from tests/node_modules (cd tests && npm ci); set PLAYWRIGHT_BROWSERS_PATH if needed.
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";
import { execFileSync } from "node:child_process";

const require = createRequire(import.meta.url);
let pw;
for (const m of ["playwright", "../../tests/node_modules/playwright", "/opt/node22/lib/node_modules/playwright", "/opt/node-tools/node_modules/playwright"]) {
  try { pw = require(m); break; } catch { /* next */ }
}
if (!pw) { console.error("Playwright not found; run `cd tests && npm ci` first"); process.exit(2); }

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith("--")) { args[a.slice(2)] = process.argv[++i]; }
}
const HERE = dirname(fileURLToPath(import.meta.url));
const BEFORE = resolve(args.before || "");
const AFTER = resolve(args.after || "");
const OUT = resolve(args.out || HERE);
if (!args.before || !args.after) { console.error("usage: node evidence/pr881/shoot.mjs --before <dir> --after <dir> [--out <dir>]"); process.exit(2); }
mkdirSync(OUT, { recursive: true });

const git = (dir, a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8" }).trim();
const REV = {
  before: git(BEFORE, ["rev-parse", "HEAD"]),
  after: git(AFTER, ["rev-parse", "HEAD"]),
  beforeDirty: git(BEFORE, ["status", "--porcelain"]),
  afterDirty: git(AFTER, ["status", "--porcelain"]),
};
if (REV.beforeDirty || REV.afterDirty) {
  console.error("worktrees must be clean", { beforeDirty: REV.beforeDirty, afterDirty: REV.afterDirty });
  process.exit(2);
}

/* ---------- synthetic fixture (same states as the r2 shots) ---------- */
const TMP = mkdtempSync(join(tmpdir(), "pr881-shoot-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const txt = md => [{ type: "text", md }];
const CHOICES = [{ id: "a", md: "speed rises" }, { id: "b", md: "energy lost" }, { id: "c", md: "work is μmgL" }];
const mc = (code, title, body) => ({
  code, title, type: "mc", shuffle: false, body: txt(body), choices: CHOICES, correct: "a",
  wrong: [{ choice: "b", hint: "QUACK. Energy is not lost; it becomes heat." }],
  saccharine: { title, key: "Use: energy conservation\nAnswer: a", slip: { b: "Energy is not lost." } },
});
const LONG_BODY = "A block slides down a frictionless ramp of height h and then crosses a rough patch of length L. Which statement best describes its motion after the patch?";
const SHORT_BODY = "A block slides down a frictionless ramp of height h. Which quantity stays constant?";
writeFileSync(join(BANKS, "BANK_LONG.json"), JSON.stringify({ v: 20261022, problems: [mc("CALC1_LONG1", "Long MC", LONG_BODY)] }));
writeFileSync(join(BANKS, "BANK_SHORT.json"), JSON.stringify({ v: 20261022, problems: [mc("CALC1_SHORT1", "Short MC", SHORT_BODY)] }));

const REPLY = [
  "QUACK~ (•ω•)9",
  "POOF! Here is the reason.",
  "1. On the ramp, gravitational potential energy becomes kinetic energy.",
  "2. On the rough patch, friction removes mechanical energy as heat.",
  "3. The work done by friction is W = -μmgL.",
  ...Array.from({ length: 12 }, (_, i) => `Extra detail line ${i + 1}: keep following the energy accounting step by step.`),
].join("\n");

const freePort = () => new Promise((res, rej) => {
  const s = createServer();
  s.on("error", rej);
  s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); });
});
async function startServer(repo) {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const tries = join(mkdtempSync(join(tmpdir(), "pr881-tries-")), "tries.json");
  const srv = spawn("python3", [join(repo, "server", "http_server", "serve.py"), String(port)], {
    env: { ...process.env, STEM_TODAY: "2026-12-18", STEM_BANKS: BANKS, STEM_TRIES: tries, STEM_FRONT: "BANK_LONG",
      OPENROUTER_API_KEY: "", OPENROUTER_BASE: "", CLAUDE_API: "" },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let err = "";
  srv.stderr.on("data", d => { err += d; });
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(base + "/"); if (r.ok) return { srv, base, port, stderr: () => err }; } catch { /* retry */ }
    await new Promise(r => setTimeout(r, 100));
  }
  srv.kill();
  throw new Error("serve.py did not start: " + err.slice(-500));
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const painted = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

async function makePage(browser, { width, height, phone, base }) {
  const ctx = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 1, hasTouch: phone, ...(phone ? { isMobile: true } : {}),
    serviceWorkers: "block", reducedMotion: "no-preference",
  });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("stem-ob", "done");
      localStorage.setItem("stem-jev", "0");
      localStorage.setItem("stem-voice", "off");
      for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9");
    } catch { /* blocked */ }
  });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  const state = { page, ctx, errors: [], reqs: [] };
  page.on("pageerror", e => state.errors.push(String(e)));
  page.on("request", r => { state.reqs.push(r.url()); });
  await page.route("**/explain", r => r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: REPLY }));
  return state;
}

async function openWrong(browser, base, { width, height, phone, bank, code }) {
  const st = await makePage(browser, { width, height, phone, base });
  const { page } = st;
  await page.goto(`${base}/?ui=v7#${bank}`);
  await page.waitForFunction(() => !document.getElementById("splash") && !document.getElementById("freeze").hidden && !!window.__drill?.state, null, { timeout: 15000 });
  await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c, code, { timeout: 8000 });
  await page.evaluate(() => document.fonts?.ready);
  await sleep(350);
  await page.click('#q .opt[data-id="b"]');
  await page.waitForFunction(() => { const b = document.querySelector("#mcGo"); return !!b && !b.hidden && getComputedStyle(b).display !== "none"; }, null, { timeout: 4000 });
  await page.click("#mcGo");
  await page.waitForFunction(() => window.__drill.state.tries.length > 0, null, { timeout: 6000 });
  await sleep(250);
  return st;
}

async function openCluck(page, { phone }) {
  if (!(await page.evaluate(() => window.stemCluckOpen?.()))) {
    const btn = page.locator("#cluckBtn");
    if (await btn.count() && await btn.isVisible()) await btn.click();
    else await page.evaluate(() => window.stemClOpen("explain", null));
  }
  await page.waitForFunction(() => window.stemCluckOpen?.(), null, { timeout: 4000 });
  if (phone) await page.waitForFunction(() => document.getElementById("cluck")?.dataset.state === "peek", null, { timeout: 5000 });
  await page.waitForFunction(() => {
    const w = document.querySelector("#cluck .wtext");
    return !!w && /Extra detail line 12/.test(w.textContent || "") || !!(w && w.classList.contains("wrun"));
  }, null, { timeout: 12000 }).catch(() => {});
  // skip any typing animation, then wait for it to finish and the sheet to settle
  await page.evaluate(() => { const w = document.querySelector("#cluck .wtext"); if (w?.classList.contains("wrun")) w.click(); });
  await page.waitForFunction(() => { const w = document.querySelector("#cluck .wtext"); return !!w && !w.classList.contains("wrun") && /Extra detail line 12/.test(w.textContent || ""); }, null, { timeout: 12000 });
  await sleep(550);
}

const geom = page => page.evaluate(() => {
  const el = document.getElementById("cluck"), bd = el.querySelector(".cl-bd"), ft = el.querySelector(".cl-ft"), bdEl = el.querySelector("#clTabEP");
  const r = el.getBoundingClientRect(), f = ft.getBoundingClientRect();
  const opts = [...document.querySelectorAll("#q .choices .opt")].map(o => o.getBoundingClientRect().bottom);
  return {
    ui7: document.documentElement.classList.contains("ui-v7"), pbTile: !!document.querySelector("#pbTile"), pbHidden: document.querySelector("#pbTile")?.hidden,
    url: location.href, state: el.dataset.state || "", top: +r.top.toFixed(1), height: +r.height.toFixed(1),
    radius: getComputedStyle(el).borderTopLeftRadius, ftBottom: +f.bottom.toFixed(1), innerH: innerHeight,
    clTop: el.style.getPropertyValue("--cl-top"), scrollTop: bd.scrollTop, scrollH: bd.scrollHeight,
    lastTileBottom: opts.length ? +Math.max(...opts).toFixed(1) : null,
    bodyTop: bdEl ? +bdEl.getBoundingClientRect().top.toFixed(1) : null,
  };
});

const waitSettled = async page => {
  await painted(page);
  await sleep(500);
  await painted(page);
};

async function shoot(page, file, label, results) {
  const g = await geom(page);
  if (!g.ui7 || !g.pbTile || g.pbHidden) throw new Error(`${label}: new-UI check failed: ${JSON.stringify(g)}`);
  if (/vercel\.app/.test(g.url)) throw new Error(`${label}: vercel url`);
  await page.screenshot({ path: join(OUT, file) });
  results[label] = g;
  console.log("SHOT", label, JSON.stringify({ top: g.top, radius: g.radius, ftBottom: g.ftBottom, scrollTop: g.scrollTop, lastTileBottom: g.lastTileBottom, state: g.state, ui7: g.ui7, pbTile: g.pbTile }));
}

async function shootTag(browser, tag, base, results) {
  // 1-4: phone long MC
  {
    const st = await openWrong(browser, base, { width: 390, height: 844, phone: true, bank: "BANK_LONG", code: "CALC1_LONG1" });
    const { page } = st;
    await openCluck(page, { phone: true });
    await waitSettled(page);
    await shoot(page, `390x844-long-peek-${tag}.png`, "390x844-long-peek", results);
    const peekTop = (await geom(page)).top;
    const bar = await page.locator("#cluck .cl-bar").boundingBox();
    const x = Math.round(bar.x + bar.width / 2), y = Math.round(bar.y + bar.height / 2);
    // drag up 170 px and hold (same gesture as the r2 mid-drag view)
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x, Math.max(5, y - 170), { steps: 14 });
    await painted(page);
    await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "dragging", null, { timeout: 3000 });
    await shoot(page, `390x844-long-middrag-${tag}.png`, "390x844-long-middrag", results);
    // continue to full, then release slowly so snap picks full
    await page.mouse.move(x, Math.max(2, y - peekTop - 30), { steps: 12 });
    await painted(page);
    await page.waitForTimeout(110);
    await page.mouse.up();
    await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "full", null, { timeout: 5000 });
    await waitSettled(page);
    await shoot(page, `390x844-long-full-${tag}.png`, "390x844-long-full", results);
    // full + scrolled reply
    await page.evaluate(() => { const bd = document.querySelector("#cluck .cl-bd"); bd.scrollTop = 260; });
    await painted(page); await sleep(150);
    await shoot(page, `390x844-long-full-scroll-${tag}.png`, "390x844-long-full-scroll", results);
    if (st.errors.length) throw new Error(tag + " long page errors: " + st.errors.join(" | "));
    await st.ctx.close();
  }
  // 5: phone short MC first stop
  {
    const st = await openWrong(browser, base, { width: 390, height: 844, phone: true, bank: "BANK_SHORT", code: "CALC1_SHORT1" });
    const { page } = st;
    await openCluck(page, { phone: true });
    await waitSettled(page);
    await shoot(page, `390x844-short-peek-${tag}.png`, "390x844-short-peek", results);
    if (st.errors.length) throw new Error(tag + " short page errors: " + st.errors.join(" | "));
    await st.ctx.close();
  }
  // 6: desktop long MC, Cluck open
  {
    const st = await openWrong(browser, base, { width: 1280, height: 800, phone: false, bank: "BANK_LONG", code: "CALC1_LONG1" });
    const { page } = st;
    await openCluck(page, { phone: false });
    await waitSettled(page);
    await shoot(page, `1280x800-long-peek-${tag}.png`, "1280x800-long-peek", results);
    if (st.errors.length) throw new Error(tag + " desktop page errors: " + st.errors.join(" | "));
    await st.ctx.close();
  }
}

const results = { before: {}, after: {} };
const browser = await pw.chromium.launch({ headless: true, args: ["--no-sandbox"] });
try {
  for (const [tag, repo, baseUrl] of [["before", BEFORE, null], ["after", AFTER, null]]) {
    const srv = await startServer(repo);
    try {
      console.log(`== ${tag} ${REV[tag]} ${srv.base}`);
      await shootTag(browser, tag, srv.base, results[tag]);
    } finally {
      srv.srv.kill();
      await sleep(150);
    }
  }
} finally {
  await browser.close();
}
const meta = { before: REV.before, after: REV.after, generatedAt: new Date().toISOString(), results };
writeFileSync(join(OUT, "metrics.json"), JSON.stringify(meta, null, 2));
console.log("WROTE", join(OUT, "metrics.json"));
