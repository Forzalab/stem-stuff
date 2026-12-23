// CARD-GAPS smoke (Tony Dec 1, #802): PROXIMITY GROUPING of the answer card's elements. Gaps between RELATED elements stay equal (+-0.5px): the
// column gutter == the row gap between tiles (every row incl. the full-width last tile), and the card -> answers gap C == the answers -> feedback gap D
// while the key sits below; with the key beside the pick or as a tile, D is .75rem and C stays 1.5rem. Gaps between DISTANT groups are larger than gaps inside a group: C and D > row gap. Checked on MC (text), pick-all and MC (math), in three
// states (open, wrong, right) at 390 / 1440 / 1920. Prints every adjacent-pair gap (px).   node tests/card-gaps.smoke.mjs [port]
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./pw-browser.mjs";
import { serverUp, freePort } from "./lib/boot.mjs";

const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || await freePort()), BASE = `http://127.0.0.1:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "cgap-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const ch = (...m) => m.map((md, i) => ({ id: "abcdefg"[i], md }));
const sac = { title: "Gap probe", key: "Use: a\nAnswer: a", slip: { b: "b slip" } };
const mc = (code, choices, correct, extra = {}) => ({ code, type: "mc", shuffle: false, body: [{ type: "text", md: "Pick the right one." }], choices, correct,
  wrong: choices.map(c => ({ choice: c.id, hint: "QUACK. Not " + c.id + ", the reciprocal of the period is frequency, one more factor is needed." })).filter(w => w.choice !== correct), saccharine: sac, ...extra });
const TXT = ch("Option A with a few words", "Option B with a few words", "Option C with a few words", "Option D with a few words", "Option E with a few words", "Option F with a few words", "Option G with a few words");
writeFileSync(join(BANKS, "BANK_CGAP.json"), JSON.stringify({ v: 20261022, problems: [
  mc("CALC1_GP1", TXT, "a"),
  { ...mc("CALC1_GP2", TXT.slice(0, 5), ["a", "c"]), pick: "all", miss: "QUACK. miss", wrong: ["b", "d", "e"].map(c => ({ choice: c, error: "misread", hint: "QUACK. Not " + c })) },
  mc("CALC1_GP3", ch("$-80.0$", "$1.57$", "$120$", "$2.09$", "$-100$", "$37.7$", "$\\dfrac{1.05\\cdot 10^{3} + 2.5x^{2} - \\sqrt{x+9}}{4.0 + \\dfrac{y}{3}} = 1.05\\ \\text{rad/s}$"), "a", { choice_style: "math" }),
] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "" }, stdio: "ignore" });
await serverUp(BASE);
let fails = 0;
async function step(name, fn) { try { await fn(); console.log("ok  ", name); } catch (e) { fails++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); } }
const browser = await launchBrowser(pw);
/* every adjacent-pair gap of the answer card, in px: C = card -> first tile row, row = between tile rows, col = between tiles of one row, D = last tile row -> the first visible thing under the
   choices (the miss hint card, else the Check / Next key row); cap = a pick-all caption -> first tile row (joins the tile group) */
async function gaps(code, w, state) {
  const c = await browser.newContext({ viewport: { width: w, height: 900 }, serviceWorkers: "block" });
  await c.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off");
    for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-ui", "v7"); } catch { /* */ } });
  const p = await c.newPage();
  await p.goto(BASE + "/#BANK_CGAP");
  await p.waitForFunction(() => /^CALC1_/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 10000 }).catch(async e => { console.log("DBG", await p.evaluate(() => document.querySelector("#pcode")?.textContent + "|" + location.href)); throw e; });
  await p.evaluate(h => { location.hash = h; }, code);
  await p.waitForFunction(h => document.querySelector("#pcode")?.textContent === h, code, { timeout: 8000 });
  await p.waitForFunction(() => !!document.querySelector("#q .choices")?.dataset.bento && !document.querySelector("#splash"), null, { timeout: 15000 });
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
  const pick = async l => { await p.click(`#q .opt[data-l="${l}"]`); };
  if (state === "wrong") { if (code === "CALC1_GP2") { await pick("B"); await p.click("#mcGo"); } else { await pick("B"); await p.click("#mcGo"); } await p.waitForTimeout(1000); }
  if (state === "right") { if (code === "CALC1_GP2") { await pick("A"); await pick("C"); await p.click("#mcGo"); } else { await pick("A"); await p.click("#mcGo"); } await p.waitForTimeout(1000); }
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(250);   // the page may have scrolled to the Check key: the sticky card would then sit over the tiles
  if (process.env.SHOTS) { mkdirSync(process.env.SHOTS, { recursive: true }); await p.evaluate(() => document.querySelector("#problem").scrollIntoView({ block: "start" })); await p.screenshot({ path: join(process.env.SHOTS, `${code}-${w}-${state}.png`) }); }
  const g = await p.evaluate(() => {
    const R = e => e.getBoundingClientRect(), vis = e => { const r = R(e), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
    const card = R(document.querySelector("#problem")), choices = document.querySelector("#q .choices");
    // C1: beside splits a picked tile into its .opt + the .chk.key-slot key inside the same .ch; tile mode puts the key as the last flex item.
    // Both are answer shapes in the answers group, so include the visible key slot when measuring the column gutter / row gap.
    const tiles = [...document.querySelectorAll("#q .choices .ch")].map(e => R(e.querySelector(".opt") || e)).concat([...choices.querySelectorAll(".chk.key-slot")].filter(vis).map(R)), out = { rows: [], col: [], key: choices.dataset.key };
    const rows = []; for (const t of tiles) { const r = rows.find(r => Math.abs(r.top - t.top) < 3); if (r) { r.items.push(t); r.bottom = Math.max(r.bottom, t.bottom); } else rows.push({ top: t.top, bottom: t.bottom, items: [t] }); }
    const how = [...document.querySelectorAll("#q > .how:not(.phow)")].filter(vis).map(R)[0];   // pick-all caption: it belongs to the answers, so it joins the answers' group
    out.C = (how ? how.top : rows[0].top) - card.bottom; out.cap = how ? rows[0].top - how.bottom : null;
    for (let i = 1; i < rows.length; i++) out.rows.push(rows[i].top - rows[i - 1].bottom);
    for (const r of rows) { r.items.sort((a, b) => a.left - b.left); for (let i = 1; i < r.items.length; i++) out.col.push(r.items[i].left - r.items[i - 1].right); }
    const last = rows[rows.length - 1].bottom, under = [...document.querySelectorAll("#q .chk .cluck, #q .chk .send, #q .chk .nx, #q #mcGo, #fb")].filter(vis).map(R).filter(r => r.top >= last - 1).sort((a, b) => a.top - b.top)[0];
    const pr = document.createElement("i"); pr.style.cssText = "position:absolute;visibility:hidden;color:var(--correct)"; document.body.appendChild(pr);
    const ok = document.querySelector("#q .opt:is(.right, .kept):not(.reveal)"), dim = [...document.querySelectorAll("#q .ch")].find(e => !e.querySelector(".opt:is(.right, .kept, .reveal, .wrong, [aria-checked=true])"));
    const tick = ok && (ok.querySelector(".vg") || ok.querySelector(".badge"));
    out.v = ok ? { bg: getComputedStyle(ok).backgroundColor, green: getComputedStyle(pr).color, tick: tick ? getComputedStyle(tick).color : null, dim: dim ? +getComputedStyle(dim.querySelector(".opt")).opacity : null } : null; pr.remove();
    out.D = under ? under.top - last : null; out.root = parseFloat(getComputedStyle(document.documentElement).fontSize);
    return out;
  });
  await c.close(); return g;
}
const f = n => n == null ? "-" : n.toFixed(1), uniq = a => a.length ? Math.max(...a) - Math.min(...a) : 0;
/* the matrix stays inside the smokes lane's 240 s budget: MC text at every width and state; pick-all and MC math at 1440 (all states) and pick-all at 390 */
const CASES = [];
for (const w of (process.env.W || "390,1440,1920").split(",").map(Number)) {
  for (const st of ["open", "wrong", "right"]) CASES.push([w, "CALC1_GP1", "MC text", st]);
  if (w === 1440) for (const st of ["open", "wrong", "right"]) CASES.push([w, "CALC1_GP2", "pick-all", st], [w, "CALC1_GP3", "MC math", st]);
  if (w === 390) for (const st of ["open", "right"]) CASES.push([w, "CALC1_GP2", "pick-all", st]);
}
for (const [w, code, what, state] of CASES.filter(c => !process.env.ONLY || c[1] === process.env.ONLY))
  await step(`${w}px ${what} ${state}: related gaps equal, distant groups larger`, async () => {
    const g = await gaps(code, w, state), inner = [...g.rows, ...g.col, ...(g.cap == null ? [] : [g.cap])];
    console.log(`      C ${f(g.C)} | rows ${g.rows.map(f).join(",")} | cols ${g.col.map(f).join(",")} | cap ${f(g.cap)} | D ${f(g.D)} | root ${g.root}`);
    if (state === "right") { console.log("      verdict", JSON.stringify(g.v));
      assert.ok(g.v, "the correct pick should be marked");
      assert.equal(g.v.bg, "rgb(12, 44, 34)", "the correct pick wears the green-900 fill");
      assert.equal(g.v.tick, g.v.green, "the correct pick's tick uses --correct green");
      if (g.v.dim != null) assert.ok(g.v.dim < 1, "the other options must be dimmed (inactive) once the verdict is in"); }
    assert.ok(uniq(inner) <= 0.5, "tile gaps differ (col gutter vs row gaps), px: " + JSON.stringify({ rows: g.rows, col: g.col }));
    // C1 gap model: card -> answers stays --s5 (1.5rem). When the key is below (pick-all / below layout), the feedback row is the .chk row under the choices at --s5 too (C == D).
    // When the key lives in the choices (beside / tile), there is no .chk row below; the miss hint is #fb at --s3 (.75rem) (measured and pinned), still a larger gap than the .5rem in-group gaps.
    assert.ok(Math.abs(g.C - 1.5 * g.root) <= 0.6, `C (card -> answers) should be --s5 (1.5rem * ${g.root} = ${f(1.5 * g.root)}): ${f(g.C)}`);
    if (g.D != null) {
      if (g.key === "below") assert.ok(Math.abs(g.C - g.D) <= 0.5 && Math.abs(g.D - 1.5 * g.root) <= 0.6, `C (card -> answers) ${f(g.C)} != D (answers -> below key/feedback row) ${f(g.D)} in the below layout (key ${g.key})`);
      else assert.ok(Math.abs(g.D - 0.75 * g.root) <= 0.6, `D (answers -> #fb hint) should be --s3 (.75rem * ${g.root} = ${f(0.75 * g.root)}) when the key is in the choices (${g.key}): ${f(g.D)}`);
    }
    assert.ok(g.C > Math.max(...inner) + 4 && (g.D == null || g.D > Math.max(...inner) + 3), `distant gaps must exceed the in-group gap: C ${f(g.C)} D ${f(g.D)} in-group ${f(Math.max(...inner))}`);
  });
await browser.close(); srv.kill();
if (fails) { console.log(fails + " FAIL"); process.exit(1); }
console.log("all ok");
