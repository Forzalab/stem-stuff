#!/usr/bin/env node
// ===== CODEMAP HEADER (comment only, no logic). Map of all files: CODEMAP.md at the repo root. =====
// FILE: rest-state-diff.mjs
// WHAT: Gate "rest-state compare": builds nothing, serves a base and a head tree on loopback, opens every rest state below in both,
//       and is red when a screen's layout changed and the PR text does not declare it. No stored golden file: base vs head.
// RUN: node tools/operations/rest-state-diff.mjs --base <dir|ref> --head <dir|ref> --out <dir> [--ports 8821,8822] [--only a,b]
//      From the repo root (playwright and tests/pw-browser.mjs come from the current folder). PR_BODY = the PR text.
// EXIT: 0 = no undeclared change; 1 = an undeclared change; 2 = the gate could not run (a state fails on base AND head, bad args).
// DECLARE (in the PR text):   ## States this PR changes
//                             - <state>@<width>: <why>          (@<width> left out = both widths)
// SKELETON: every visible element under <body>: a DOM path (tag + #id or .first-class, numbered among same-key siblings), document
//      order, box in viewport px rounded to 0.5, "has text" flag. Text and colour are NOT compared (v1).
// result.json in --out (another gate reads it: add fields, never rename):
//      { base, head, seconds, states: [{ name, width, changed, declared, diff: [string], before_png, after_png,
//        before_sha256, after_sha256, parts }] }   png = file name inside --out, set for CHANGED states only (else null).
//      parts = every state and width, from the HEAD tree ([] if not reached): [{ container, path, kinds: [..] }] = each
//      element with 2+ visible element children; container and kinds are "#id", ".first-class" or the bare tag.
// SECTIONS (in file order): §states · §compare · §declare · §trees · §page · §main
// No static repo imports: CI runs the base ref's copy from a temp folder. Only the browser start (launchBrowser, live host closed)
// is loaded from the current folder, like playwright, so that helper is the PR's copy.
import { createRequire } from "node:module";
import { spawn, execFileSync, execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, statSync, mkdtempSync, mkdirSync, rmSync, writeFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// == §states ==
export const WIDTHS = [390, 1280];
const HEIGHT = { 390: 844, 1280: 800 };
const FIELD = "#ff :is(input, textarea)";
/* name | how to reach | root selector | go(h). Not listed: Cluck untouched WITHOUT a starter chip: no item in the tree's data has a Cluck key
   and no starter, so that panel cannot be opened before a first try. */
export const STATES = [
  { name: "welcome-first", how: "first visit, empty storage", root: "body", fresh: true, go: h => h.open("") },
  { name: "q-choice", how: "#PSY4_AA2, untouched", root: "body", go: h => h.question("PSY4_AA2", "#q .opt") },
  { name: "q-number", how: "#CALC1_T6B, untouched", root: "body", go: h => h.question("CALC1_T6B", FIELD) },
  { name: "q-proof", how: "#PSY4_CEA, untouched", root: "body", go: h => h.question("PSY4_CEA", "#ans, " + FIELD) },
  { name: "wrong-choice", how: "#PSY4_AA2, answer b", root: "body", go: async h => { await h.question("PSY4_AA2", "#q .opt"); await h.pick("b"); } },
  { name: "wrong-number", how: "#CALC1_T6B, type 7", root: "body", go: async h => { await h.question("CALC1_T6B", FIELD); await h.type("7"); } },
  { name: "right-choice", how: "#PSY4_AA2, answer a", root: "body", go: async h => { await h.question("PSY4_AA2", "#q .opt"); await h.pick("a"); } },
  { name: "right-number", how: "#CALC1_T6B, type 12", root: "body", go: async h => { await h.question("CALC1_T6B", FIELD); await h.type("12"); } },
  { name: "cluck-idle-starter", how: "Cluck open on #PSY4_AA2, untouched", root: "body", go: async h => { await h.question("PSY4_AA2", "#q .opt"); await h.cluck(); await h.see("#cluck .cl-starter"); } },
  { name: "cluck-chip-chat", how: "Cluck on #PSY4_AA2, starter chip pressed", root: "body", go: async h => { await h.question("PSY4_AA2", "#q .opt"); await h.cluck(); await h.click("#cluck .cl-starter:visible"); await h.see("#cluck .cl-thread .wreply"); } },
  { name: "cluck-after-miss", how: "#PSY4_AA2, answer b, then Cluck", root: "body", go: async h => { await h.question("PSY4_AA2", "#q .opt"); await h.pick("b"); await h.rest(); await h.cluck(); } },
  { name: "question-list", how: "#BANK_PSY4, list button", root: "body", go: async h => { await h.question("BANK_PSY4", "#q .opt", false); await h.domClick("#qlistBtn"); await h.see("#qlist a"); } },
];
/* not walked: the splash, and the glass-lens copies of the page (aria-hidden duplicates: each change would be reported twice) */
const SKIP = "#splash, .ag-clone, .g-copy, script, style, template, noscript, link, meta";
/* walked as one box: drawings and typeset math (their inside is hundreds of glyph parts) */
const LEAF = "svg, canvas, video, iframe, img, .katex";
const TOLERANCE = 0.5;

// == §compare ==
const label = path => { const parts = path.split(">"); const short = s => s.replace(/^[a-z0-9-]+(?=[#.])/i, ""); const last = short(parts.at(-1)); return /^[#.]/.test(last) || parts.length < 2 ? last : `${short(parts.at(-2))} ${last}`; };
const parentOf = path => path.slice(0, path.lastIndexOf(">"));

/* a, b: skeletons = [{ path, box: [left, top, width, height], text }] in document order. Returns diff lines; [] = same. */
export function compare(a, b) {
  const A = new Map(a.map(n => [n.path, n])), B = new Map(b.map(n => [n.path, n]));
  const out = [];
  /* ORDER: the common children of one parent, in the order of each side */
  const kids = (list, other) => { const m = new Map(); for (const n of list) if (other.has(n.path)) { const p = parentOf(n.path); if (!m.has(p)) m.set(p, []); m.get(p).push(n.path); } return m; };
  const ka = kids(a, B), kb = kids(b, A);
  for (const [p, before] of ka) {
    const after = kb.get(p);
    if (before.join("\n") !== after.join("\n")) { const names = l => "[" + l.map(x => label(x.slice(x.lastIndexOf(">")))).map(s => s.replace(/^>/, "")).join(", ") + "]"; out.push(`ORDER changed in ${label(p)}: ${names(before)} -> ${names(after)}`); }
  }
  /* ADDED / REMOVED: only the top of a new or gone branch */
  const tops = (list, other) => { const gone = new Set(list.filter(n => !other.has(n.path)).map(n => n.path)); return [...gone].filter(p => { for (let q = parentOf(p); q.includes(">"); q = parentOf(q)) if (gone.has(q)) return false; return true; }); };
  for (const p of tops(b, A)) out.push(`ADDED ${label(p)} in ${label(parentOf(p))} (top ${B.get(p).box[1]}, height ${B.get(p).box[3]})`);
  for (const p of tops(a, B)) out.push(`REMOVED ${label(p)} from ${label(parentOf(p))} (top ${A.get(p).box[1]}, height ${A.get(p).box[3]})`);
  /* MOVED / RESIZED */
  for (const n of a) {
    const m = B.get(n.path); if (!m) continue;
    const d = ["left", "top", "width", "height"].map((k, i) => Math.abs(n.box[i] - m.box[i]) > TOLERANCE ? `${k} ${n.box[i]} -> ${m.box[i]}` : "").filter(Boolean);
    if (d.length) out.push(`${label(n.path)} ${d.join(", ")}`);
  }
  return out;
}

/* every container with 2+ visible element children, and their kinds in document order, in plain CSS form (#id, .first-class, else tag) */
export function partsOf(skeleton) {
  const kind = seg => { const m = /^([a-z0-9-]+)(?:([#.])(.*?))?(?::\d+)?$/i.exec(seg); return m[2] ? m[2] + m[3] : m[1]; };
  const by = new Map();
  for (const n of skeleton) { const p = parentOf(n.path); if (!by.has(p)) by.set(p, []); by.get(p).push(kind(n.path.slice(p.length + 1))); }
  return [...by].filter(([, kinds]) => kinds.length > 1).map(([path, kinds]) => ({ container: kind(path.slice(path.lastIndexOf(">") + 1)), path, kinds }));
}

// == §declare ==
export function parseDeclared(body) {
  const lines = String(body || "").replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/);
  const at = lines.findIndex(l => /^##\s+States this PR changes\s*$/i.test(l));
  const list = [], bad = [];
  if (at >= 0) for (const l of lines.slice(at + 1)) {
    if (/^#{1,2}\s/.test(l)) break;
    if (!/^\s*[-*]\s/.test(l)) continue;
    const m = /^\s*[-*]\s+`?([a-z0-9-]+)(?:@(\d+))?`?\s*:\s*(\S.*)$/i.exec(l);
    if (m) list.push({ state: m[1].toLowerCase(), width: m[2] ? Number(m[2]) : null, why: m[3].trim() }); else bad.push(l.trim());
  }
  return { list, bad };
}
/* results: [{ name, width, changed }] -> sets .declared; returns the undeclared changes and the lines that matched no change */
export function judge(results, declared) {
  const hit = (d, r) => d.state === r.name && (d.width === null || d.width === r.width);
  for (const r of results) r.declared = declared.some(d => hit(d, r));
  return { undeclared: results.filter(r => r.changed && !r.declared), stale: declared.filter(d => !results.some(r => r.changed && hit(d, r))) };
}

// == §trees ==
/* a folder is used as it is; anything else is a git ref of the current repo, unpacked into a temp folder */
function tree(spec, temps) {
  if (existsSync(spec) && statSync(spec).isDirectory()) return { dir: resolve(spec), id: resolve(spec) };
  const sha = execFileSync("git", ["rev-parse", "--verify", `${spec}^{commit}`], { encoding: "utf8" }).trim();
  const dir = mkdtempSync(join(tmpdir(), "rest-state-")); temps.push(dir);
  const skip = ["tests", "archive", "shots", "docs"].map(x => `--exclude=${x}`).join(" ");
  execSync(`set -o pipefail; git archive ${sha} | tar -x ${skip} -C '${dir}'`, { shell: "/bin/bash", cwd: execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim() });
  return { dir, id: sha };
}
/* serve.py binds 0.0.0.0: this shim pins the socket to loopback. No key or token of the caller reaches the tree's server. */
const SHIM = `import runpy,socketserver,sys
o=socketserver.TCPServer.__init__
socketserver.TCPServer.__init__=lambda s,a,*r,**k: o(s,("127.0.0.1",a[1]),*r,**k)
f=sys.argv[1]; sys.argv=sys.argv[1:]; sys.path.insert(0,f.rsplit("/",1)[0]); runpy.run_path(f,run_name="__main__")`;
async function serve(dir, port) {
  const url = `http://127.0.0.1:${port}`, tries = mkdtempSync(join(tmpdir(), "rest-tries-"));
  if (await fetch(url).then(() => true, () => false)) throw new Error(`port ${port} already answers: refusing to test an unknown server`);
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, STEM_TRIES: join(tries, "tries.json"), SERVE_LEASE: "0", PYTHONDONTWRITEBYTECODE: "1" };
  const proc = spawn("python3", ["-c", SHIM, join(dir, "server/http_server/serve.py"), String(port)], { cwd: dir, env, stdio: ["ignore", "ignore", "pipe"] });
  let err = ""; proc.stderr.on("data", d => { err = (err + d).slice(-2000); });
  const stop = async () => { if (proc.exitCode === null && proc.signalCode === null) { proc.kill(); await new Promise(r => proc.once("exit", r)); } rmSync(tries, { recursive: true, force: true }); };
  for (let i = 0; i < 200 && proc.exitCode === null; i++) {
    try { if ((await fetch(url + "/")).ok) return { url, stop }; } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 100));
  }
  await stop(); throw new Error(`serve.py of ${dir} did not start on ${url}: ${err}`);
}

// == §page ==
/* same in both trees: seeded dice (choices are shuffled per load), a used device, no voice, no Jev nudges */
const init = fresh => {
  let a = 1234567;
  Math.random = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  if (fresh) return;
  try { const s = localStorage; s.setItem("stem-ob", "done"); s.setItem("stem-voice", "off"); s.setItem("stem-jev", "0"); s.setItem("stem-key-moved-1", "1"); for (const b of ["right", "miss", "three", "redo"]) s.setItem("stem-ob-rw-" + b, "9"); } catch { /* blocked */ }
};
/* in the page: the skeleton of `root`, once it has been the same for `frames` painted frames and no finite animation runs */
function restSkeleton([root, skip, leaf, frames, ms]) {
  const dump = () => {
    const out = [], half = v => Math.round(v * 2) / 2;
    const walk = (el, path) => {
      const seen = {};
      for (const c of el.children) {
        const cls = c.classList[0], key = c.localName + (c.id ? "#" + c.id : cls ? "." + cls : "");
        const n = seen[key] = (seen[key] || 0) + 1, p = `${path}>${key}${n > 1 ? ":" + n : ""}`;
        if (c.matches(skip)) continue;
        const cs = getComputedStyle(c);
        if (cs.display === "none" || cs.opacity === "0") continue;
        const r = c.getBoundingClientRect();
        if (cs.visibility === "visible" && r.width >= 2 && r.height >= 2) out.push({ path: p, box: [half(r.left), half(r.top), half(r.width), half(r.height)], text: [...c.childNodes].some(t => t.nodeType === 3 && t.data.trim()) });
        if (!c.matches(leaf)) walk(c, p);
      }
    };
    const el = document.querySelector(root); if (el) walk(el, el.localName);
    return out;
  };
  /* the 10 s second-try countdown is a clock, not a move (tests/lib/wait.mjs settled) */
  const moving = () => document.getAnimations().some(a => { const end = a.effect?.getComputedTiming().endTime; return a.playState === "running" && !["vd-wait", "drain"].includes(a.animationName) && Number.isFinite(end) && !((a.currentTime ?? 0) >= end); });
  return new Promise((ok, no) => {
    const t0 = performance.now(); let last = "", same = 0, prev = [];
    const tick = () => {
      const now = dump(), sig = JSON.stringify(now);
      if (sig === last && !moving() && document.fonts.status === "loaded") same++; else { same = 0; if (last && sig !== last) prev = JSON.parse(last); }
      last = sig;
      if (same >= frames) return ok(now);
      if (performance.now() - t0 > ms) { const old = new Set(prev.map(n => JSON.stringify(n))); return no(new Error(`not at rest after ${ms} ms; still changing: ${now.filter(n => !old.has(JSON.stringify(n))).slice(0, 5).map(n => n.path.split(">").slice(-2).join(">")).join(" | ")}; animating: ${moving()}`)); }
      requestAnimationFrame(tick);
    };
    /* every declared face first: a face asked for late (the big card numeral) moved its box by 15 px in one run of two */
    Promise.all([...document.fonts].map(f => f.load().catch(() => {}))).then(() => document.fonts.ready).then(() => requestAnimationFrame(tick));
  });
}
function helpers(page, url, width) {
  let busy = 0;
  const seen = new Set();
  page.on("request", r => { seen.add(r); busy++; });
  for (const e of ["requestfinished", "requestfailed"]) page.on(e, r => { if (seen.delete(r)) busy--; });
  const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 15000 });
  const h = {
    async open(hash) { await page.goto(`${url}/?ui=v7${hash ? "#" + hash : ""}`); await wait(() => !document.getElementById("splash")); },
    async question(hash, ready, isCode = true) { await h.open(hash); await wait(c => (c ? window.__drill?.state?.code === c : !!window.__drill?.state?.code), isCode ? hash : null); await h.see(ready); },
    see: sel => page.locator(sel).filter({ visible: true }).first().waitFor({ timeout: 15000 }),
    click: sel => page.locator(sel).first().click({ timeout: 15000 }),
    /* a DOM click: at rest on a phone the top bar's list button is not hit-testable (tests/c4a-qlist.pw.mjs clicks it the same way) */
    domClick: sel => page.locator(sel).first().evaluate(e => e.click()),
    async graded() { await wait(() => window.__drill?.state?.tries?.length >= 1 && !document.documentElement.classList.contains("grading")); },
    async pick(id) { await h.click(`#q .opt[data-id="${id}"]`); if (await page.locator("#mcGo").isVisible()) await h.click("#mcGo"); await h.graded(); },
    async type(v) { const f = page.locator(FIELD).first(); await f.fill(v); await f.press("Enter"); await h.graded(); },
    async cluck() {
      const tab = page.locator("#cluck #clTabEP").filter({ visible: true }).first();
      if (width < 500 || !(await tab.count())) await page.locator("#cluckBtn, .cluck-btn, [aria-label^='Ask Cluck']").filter({ visible: true }).first().click({ timeout: 15000 });
      await tab.waitFor({ timeout: 15000 });
    },
    /* quiet network, then a still screen; a request that started meanwhile sends it round again */
    async rest(root = "body") {
      for (let i = 0; i < 5; i++) {
        await page.waitForLoadState("load");
        const end = Date.now() + 15000;
        while (busy > 0 && Date.now() < end) await page.evaluate(() => new Promise(r => requestAnimationFrame(r)));
        const skel = await page.evaluate(restSkeleton, [root, SKIP, LEAF, 45, 15000]);
        if (busy <= 0) return skel;
      }
      throw new Error(`not at rest: ${busy} requests still open`);
    },
  };
  return h;
}
async function capture(browser, url, state, width) {
  const phone = width < 500;
  const ctx = await browser.newContext({ viewport: { width, height: HEIGHT[width] }, hasTouch: phone, isMobile: phone, deviceScaleFactor: 2, serviceWorkers: "block", reducedMotion: "reduce", locale: "en-US", timezoneId: "America/Los_Angeles" });
  try {
    await ctx.addInitScript(init, !!state.fresh);
    /* the server shuffles choices per browser id: one fixed id per state and width, the same in both trees (own tries per state) */
    await ctx.addCookies([{ name: "sid", value: createHash("md5").update(`${state.name}@${width}`).digest("hex"), url }]);
    /* nothing but this tree's server: no video, no vercel host, no model */
    await ctx.route(u => !u.href.startsWith(url + "/") && /^https?:/.test(u.protocol), r => r.abort());
    await ctx.route("**/chat", r => r.fulfill({ status: 200, contentType: "text/plain", body: "A fixed reply from the gate.\n" }));
    await ctx.route("**/explain", r => r.fulfill({ status: 200, contentType: "text/plain", body: "A fixed hint from the gate.\n" }));
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date("2027-01-02T20:00:00Z"));
    const h = helpers(page, url, width);
    try {
      await state.go(h);
      const skeleton = await h.rest(state.root);
      if (!skeleton.length) throw new Error(`root ${state.root} has no visible part`);
      return { skeleton, png: await page.screenshot({ caret: "hide", animations: "disabled" }) };
    } catch (e) { return { error: e.message.replace(/\u001b\[\d+m/g, "").split("\n").filter(l => !/^Call log/.test(l)).slice(0, 5).join(" ").slice(0, 400), png: await page.screenshot().catch(() => null) }; }
  } finally { await ctx.close(); }
}

// == §main ==
const SHOWN = 12;   // diff lines printed per state; result.json has all
async function main(argv) {
  const t0 = Date.now(), arg = {};
  for (let i = 0; i < argv.length; i += 2) { if (!/^--(base|head|out|ports|only)$/.test(argv[i]) || argv[i + 1] === undefined) throw new Error(`bad argument: ${argv[i]}`); arg[argv[i].slice(2)] = argv[i + 1]; }
  if (!arg.base || !arg.head || !arg.out) throw new Error("usage: rest-state-diff.mjs --base <dir|ref> --head <dir|ref> --out <dir> [--ports 8821,8822] [--only a,b]");
  const ports = (arg.ports || "8821,8822").split(",").map(Number);
  const only = arg.only?.split(",");
  const states = STATES.filter(s => !only || only.includes(s.name));
  const pw = createRequire(join(process.cwd(), "tests", "package.json"))("playwright");
  mkdirSync(arg.out, { recursive: true });
  const temps = [], servers = [], results = [], broken = [];
  let browser, base, head;
  try {
    base = tree(arg.base, temps); head = tree(arg.head, temps);
    servers.push(await serve(base.dir, ports[0])); servers.push(await serve(head.dir, ports[1]));
    const { launchBrowser } = await import(pathToFileURL(resolve("tests", "pw-browser.mjs")).href);
    browser = await launchBrowser(pw, { args: ["--no-sandbox"] }, "chromium");
    for (const state of states) for (const width of WIDTHS) {
      const [a, b] = await Promise.all(servers.map(s => capture(browser, s.url, state, width)));
      const r = { name: state.name, width, changed: false, declared: false, diff: [], before_png: null, after_png: null, before_sha256: null, after_sha256: null, parts: b.error ? [] : partsOf(b.skeleton) };
      if (a.error && b.error) { broken.push(`${state.name}@${width}: base: ${a.error} | head: ${b.error}`); if (b.png) writeFileSync(join(arg.out, `${state.name}-${width}-broken.png`), b.png); }
      r.diff = a.error && b.error ? [] : a.error ? [`NOT REACHED on base: ${a.error}`] : b.error ? [`NOT REACHED on head: ${b.error}`] : compare(a.skeleton, b.skeleton);
      r.changed = r.diff.length > 0;
      if (r.changed) for (const [side, shot] of [["before", a], ["after", b]]) {
        if (!shot.png) continue;
        r[`${side}_png`] = `${state.name}-${width}-${side}.png`; r[`${side}_sha256`] = createHash("sha256").update(shot.png).digest("hex");
        writeFileSync(join(arg.out, r[`${side}_png`]), shot.png);
      }
      results.push(r);
    }
  } finally {
    await browser?.close();
    for (const s of servers) await s.stop();
    for (const d of temps) rmSync(d, { recursive: true, force: true });
  }
  const { list, bad } = parseDeclared(process.env.PR_BODY);
  const { undeclared, stale } = judge(results, list);
  const seconds = Math.round((Date.now() - t0) / 1000);
  writeFileSync(join(arg.out, "result.json"), JSON.stringify({ base: base.id, head: head.id, seconds, states: results }, null, 1) + "\n");
  for (const r of results.filter(r => r.changed)) {
    console.log(`${r.declared ? "declared " : "CHANGED  "} ${r.name}@${r.width}: ${r.diff.length} differences`);
    for (const line of r.diff.slice(0, SHOWN)) console.log(`  ${r.name}@${r.width}: ${line}`);
    if (r.diff.length > SHOWN) console.log(`  ... ${r.diff.length - SHOWN} more lines in result.json`);
  }
  for (const l of bad) console.log(`warning: not a declaration line (want "- <state>@<width>: <why>"): ${l}`);
  for (const d of stale) console.log(`warning: declared but not changed: ${d.state}${d.width ? "@" + d.width : ""}`);
  console.log(`rest-states: ${results.length} compared, ${results.filter(r => r.changed).length} changed, ${undeclared.length} undeclared, ${broken.length} broken, ${seconds} s`);
  if (broken.length) { for (const l of broken) console.log(`GATE BROKEN ${l}`); return 2; }
  if (!undeclared.length) return 0;
  console.log("\nRED: this PR changes screens its text does not declare. Look at the before/after pictures. If a change is meant, add to the PR text:\n\n## States this PR changes");
  for (const r of undeclared) console.log(`- ${r.name}@${r.width}: <why>`);
  console.log("\nthen take the visual or nonvisual label off and put it on again: this starts a new run. If it is not meant, fix the code.");
  return 1;
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(c => { process.exitCode = c; }, e => { console.error(`rest-state-diff: ${e.message}`); process.exitCode = 2; });
}
