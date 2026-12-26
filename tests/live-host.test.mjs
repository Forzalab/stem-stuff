// No browser started by the tests or tools reaches the live site (*.vercel.app). (a) every raw browser start in tests/ and tools/ is closed or listed
// with a reason; (b) a real Chromium, plain and behind a logging proxy, can not reach a made-up vercel.app name. The real site is never asked.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as PWB from "./pw-browser.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const START = /\.launch\(|launchPersistentContext\(|connectOverCDP\(/, CLOSED = /\blaunchBrowser\s*\(|\bLIVE_CLOSED_ARGS\b/;
/* raw starts that stay: each drives its own local page. A new one belongs on launchBrowser, not here */
const LOCAL = "tool: the default address is local; an address a caller passes is not checked";
const RAW = {
  "tests/e2e/offline.e2e.mjs": "serves its own copy of the site on localhost",
  "tests/overscroll.pw.mjs": "drives its own serve.py on localhost",
  "tests/queue-walk.pw.mjs": "drives its own serve.py on localhost",
  "tests/render.pw.mjs": "drives its own serve.py on localhost",
  "tests/tray-matrix.pw.mjs": "drives its own serve.py on localhost",
  "tests/test_ship.py": "only asks if Chromium starts; opens no page",
  "tools/audits/bento3_gallery.mjs": "tool: own serve.py on localhost",
  "tools/audits/bento4_gallery.mjs": "tool: own serve.py on localhost",
  "tools/audits/button_audit.mjs": LOCAL,
  "tools/audits/dogfood.mjs": LOCAL,
  "tools/audits/ick3_matrix.mjs": "tool: own serve.py on localhost",
  "tools/audits/mc-font-probe.mjs": "tool: own serve.py on localhost",
  "tools/audits/measure_slots.mjs": LOCAL,
  "tools/audits/splash_shots.mjs": LOCAL,
  "tools/bank_tools/fig_png.mjs": "tool: opens a file it wrote itself",
  "tools/benchmarks/bench-telemetry.mjs": "tool: own server on 127.0.0.1, other hosts are aborted",
  "tools/build_and_ship/splash_skeleton.mjs": LOCAL,
  "tools/operations/preview-shots.mjs": "refuses every address that is not local",
};

/* comments out, strings kept */
const code = (file, text) => file.endsWith(".py")
  ? text.replace(/("""[^]*?"""|'''[^]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|#[^\n]*/g, (m, s) => s ?? "")
  : text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`|(?<=[(,=:[!&|?{};]\s*)\/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/)|\/\*[^]*?\*\/|\/\/[^\n]*/g, (m, s) => s ?? " ");
const open = (files) => files.filter(([f, t]) => { const c = code(f, t); return START.test(c) && !CLOSED.test(c); }).map(([f]) => f);
const walk = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(e => e.name === "node_modules" ? [] : e.isDirectory() ? walk(`${dir}/${e.name}`) : /\.(mjs|cjs|js|py)$/.test(e.name) ? [`${dir}/${e.name}`] : []);

test("every raw browser start in tests/ and tools/ closes the live host or is listed with its reason", () => {
  const found = open([...walk("tests"), ...walk("tools")].map(f => [f, fs.readFileSync(path.join(ROOT, f), "utf8")])).sort();
  assert.deepEqual(found, Object.keys(RAW).sort(), "left = raw starts without launchBrowser / LIVE_CLOSED_ARGS, right = the list in this test");
});

test("the check sees a raw start, also with launchBrowser only in a comment", () => {
  const raw = "const b = await pw.chromium.launch();\n";
  assert.deepEqual(open([["a.mjs", raw], ["b.mjs", "// launchBrowser(pw) later\n" + raw], ["c.mjs", "/* LIVE_CLOSED_ARGS */\n" + raw], ["d.mjs", "const b = await launchBrowser(pw);\n" + raw]]), ["a.mjs", "b.mjs", "c.mjs"]);
});

test("launchBrowser: one rule switch with the caller's own, no proxy names, a proxy option throws, node can not look the name up", async () => {
  let got;
  const pw = { chromium: { launch: async (o) => { got = o; return { newContext: async () => ({}), newPage: async () => ({}) }; } } };
  await PWB.launchBrowser(pw, { args: ["--no-sandbox", "--host-resolver-rules=MAP a.test 127.0.0.1"], env: { HTTPS_PROXY: "x", http_proxy: "x", All_Proxy: "x", KEEP: "1" } }, "chromium");
  const rules = got.args.filter(a => a.startsWith("--host-resolver-rules="));
  assert.equal(rules.length, 1);
  assert.match(rules[0], /MAP \*\.vercel\.app 127\.0\.0\.1:9,.*,MAP a\.test 127\.0\.0\.1$/);
  assert.deepEqual([got.args[0], got.env], ["--no-sandbox", { KEEP: "1" }]);
  await assert.rejects(PWB.launchBrowser(pw, { proxy: { server: "http://127.0.0.1:1" } }, "chromium"), /proxy/);
  await assert.rejects((await import("node:dns/promises")).lookup("nothing-here.vercel.app."), /LIVE-HOST/);
});

const require = createRequire(import.meta.url);
const playwright = () => { for (const m of ["playwright", "/opt/node22/lib/node_modules/playwright", "/opt/node-tools/node_modules/playwright"]) try { return require(m); } catch { /* next */ } return null; };
const listen = async (handler) => { const s = createServer(handler); await new Promise(ok => s.listen(0, "127.0.0.1", ok)); return s; };
const LIVE = "https://nothing-here.vercel.app/", CUT = /ERR_CONNECTION_REFUSED|ERR_UNSAFE_PORT/;

for (const behindProxy of [false, true]) test(`a real browser does not reach a vercel.app name (${behindProxy ? "behind a logging proxy" : "plain"})`, { timeout: 90000 }, async (t) => {
  const pw = playwright();
  if (!pw) return t.skip("NOT COVERED: playwright is not installed");
  const seen = [], keep = { ...process.env };
  const proxy = await listen((q, s) => { seen.push(q.url); s.writeHead(502); s.end(); });
  proxy.on("connect", (q, sock) => { seen.push(q.url); sock.end("HTTP/1.1 502 Bad Gateway\r\n\r\n"); });
  const site = await listen((q, s) => { if (q.url === "/go") { s.writeHead(302, { location: LIVE }); return s.end(); } s.writeHead(200, { "content-type": "text/html" }); s.end("<!doctype html><body>local</body>"); });
  const local = `http://127.0.0.1:${site.address().port}`;
  for (const k of Object.keys(process.env)) if (/^(https?|all|no)_proxy$/i.test(k)) delete process.env[k];
  if (behindProxy) process.env.HTTPS_PROXY = `http://127.0.0.1:${proxy.address().port}`;
  let browser;
  const write = process.stderr.write, said = [];
  try {
    try { browser = await PWB.launchBrowser(pw, { args: ["--no-sandbox"] }, "chromium"); }
    catch (e) { if (/Executable doesn't exist/.test(e.message)) return t.skip("NOT COVERED: no Chromium"); throw e; }
    process.stderr.write = function (s, ...a) { if (String(s).startsWith("LIVE-HOST")) said.push(String(s)); return write.call(this, s, ...a); };
    const ctx = await browser.newContext(), page = await ctx.newPage(), answered = [];
    const why = (p) => p.then(r => `answered ${r && r.status()}`, e => e.message.split("\n")[0]);
    const check = (name, got, want) => { if (!want.test(got)) answered.push(`${name}: ${got}`); };
    const go = async (url) => { const p = await ctx.newPage(), got = await why(p.goto(url, { timeout: 8000 })); await p.close(); return got; };   // a fresh page: a failed load leaves an error page behind
    check("goto", await go(LIVE), CUT);
    check("goto with a dot at the end", await go("https://nothing-here.vercel.app./"), CUT);
    check("redirect from localhost", await go(local + "/go"), CUT);
    await page.goto(local + "/");
    const failed = page.waitForEvent("requestfailed", { timeout: 8000 }).then(r => r.failure().errorText, e => "no failed request: " + e.message.split("\n")[0]);
    await page.evaluate((u) => { const i = new Image(); i.src = u + "a.png"; document.body.append(i); }, LIVE);
    check("image", await failed, CUT);
    check("context.request", await why(ctx.request.get(LIVE, { timeout: 8000 })), /LIVE-HOST/);
    const logged = seen.filter(u => /vercel\.app/i.test(u));
    t.diagnostic(`proxy log: ${seen.length} line(s), ${logged.length} with vercel.app${seen.length ? `: ${seen.join(" ")}` : ""}`);
    assert.deepEqual({ notCut: answered, proxyLog: logged }, { notCut: [], proxyLog: [] }, "calls not cut on this machine / vercel.app lines in the proxy log");
    assert.ok(said.some(s => s.startsWith("LIVE-HOST blocked " + LIVE)), "a failed request says why on stderr");
    t.diagnostic(`${said.length} LIVE-HOST line(s) on stderr`);
  } finally {
    process.stderr.write = write;
    await browser?.close();
    proxy.close(); site.close();
    for (const k of Object.keys(process.env)) if (!(k in keep)) delete process.env[k];
    Object.assign(process.env, keep);
  }
});
