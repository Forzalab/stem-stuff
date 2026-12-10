// BUG-A smoke: a phone row toast (the twist / key-moved shape: row:true, clear:"#q, .nx", at #q) on a tall MC item
// must never lie on a choice tile or the Check key (#mcGo). Measured bounding boxes at 360x740 and 390x844.
// Own serve.py on a temp bank:   node tests/toast-choice-overlap.smoke.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp, freePort } from "./lib/boot.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : String(await freePort()), BASE = `http://127.0.0.1:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "toast-overlap-")), BANKS = join(TMP, "banks"); mkdirSync(BANKS);
const ch = (...m) => m.map((md, i) => ({ id: "abcde"[i], md }));
// a stem long enough that #q + tiles fill the phone viewport (the old float case: no room under #q)
const stem = "A considerably longer stem that wraps over several lines on a narrow phone screen so the question card plus five choice tiles plus the check key fill most of the viewport and push the bottom of the answer area down toward, and past, the foot of the screen. " + "More stem words to wrap. ".repeat(6) + "Pick a.";
const prob = { code: "CALC1_BUG1", type: "mc", shuffle: false, body: [{ type: "text", md: stem }], choices: ch("one answer here", "two answer here", "three answer here", "four answer here", "five answer here"), correct: "a", wrong: [{ choice: "b", hint: "No." }, { choice: "c", hint: "No." }], saccharine: { title: "Practice Exam 2, Question 1", key: "Use: a\nAnswer: a", slip: { b: "b slip" } } };
writeFileSync(join(BANKS, "BANK_BUG.json"), JSON.stringify({ v: 20261022, problems: [prob] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "" }, stdio: "ignore" });
await serverUp(BASE);
let failures = 0;
async function step(name, fn) { try { await fn(); console.log("ok  ", name); } catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 600)); } }
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
for (const [w, h] of [[360, 740], [390, 844]]) {
  await step(`${w}x${h}: row toast visible, zero overlap with every choice + #mcGo`, async () => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block", isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off"); localStorage.setItem("stem-ui", "v7"); localStorage.setItem("stem-key-moved-1", "1"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* blocked */ } });
    const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(e.message));
    await p.goto(BASE + "/");
    for (const s of ["#qlistBtn", "#codeChip", "#barTab"]) { if (await p.isVisible("#code")) break; if (await p.isVisible(s)) await p.click(s); }
    await p.fill("#code", "BANK_BUG"); await p.press("#code", "Enter");
    await p.waitForFunction(() => document.querySelector("#pcode")?.textContent === "CALC1_BUG1", null, { timeout: 8000 });
    await p.evaluate(() => { window.stemToast.clear(); window.stemToast.show({ row: true, duck: "twist", text: "Looking for the key?", sub: "It's at the bottom right now.", bar: false, ms: 60000, until: Date.now() + 60000, clear: "#q, .nx", at: () => document.querySelector("#q") }); });
    await p.waitForFunction(() => { const t = document.querySelector(".stoast.on"); return t && !t.getAnimations({ subtree: true }).length && t.dataset.done === "1"; }, null, { timeout: 9000 });
    const m = await p.evaluate(() => {
      const t = document.querySelector(".stoast").getBoundingClientRect();
      const ov = e => { if (!e) return -1; const r = e.getBoundingClientRect(); return Math.max(0, Math.min(t.right, r.right) - Math.max(t.left, r.left)) * Math.max(0, Math.min(t.bottom, r.bottom) - Math.max(t.top, r.top)); };
      const per = {}; for (const o of document.querySelectorAll("#q .opt")) per[o.dataset.id] = Math.round(ov(o));
      return { side: document.querySelector(".stoast").dataset.side, per, mcGo: Math.round(ov(document.querySelector("#mcGo"))) };
    });
    console.log(`     ${w}x${h} side=${m.side} choice-c overlap=${m.per.c} mcGo overlap=${m.mcGo} all=${JSON.stringify(m.per)}`);
    assert.equal(m.per.c, 0, `${w}x${h}: toast covers choice c by ${m.per.c}px^2`);
    assert.deepEqual(Object.values(m.per).filter(v => v !== 0), [], `${w}x${h}: toast covers a choice ${JSON.stringify(m.per)}`);
    assert.equal(m.mcGo, 0, `${w}x${h}: toast covers #mcGo by ${m.mcGo}px^2`);
    assert.deepEqual(errs, [], "no page errors");
    await ctx.close();
  });
}
await browser.close(); srv.kill();
console.log(failures ? `\n${failures} failed` : "\nall toast-choice-overlap checks passed");
process.exit(failures ? 1 : 0);
