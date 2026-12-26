// FIG-CENTRE (TQ-7E849C): at the default text size a figure is small (20 viewBox units a rem) and in the middle of its column;
// with bigger text it fills the column, and a diagram keeps its own size at the left. Usage: node tests/fig-centre.pw.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { freePort, serverUp } from "./lib/boot.mjs";
import { launchBrowser } from "./pw-browser.mjs";
import { CASES, gatePrograms } from "./fixtures/kind-mock/cases.mjs";
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const geo = 'Geometry("A 0,0; B 4,0; C 4,3", ["seg(A,B)", "seg(B,C)", "seg(A,C)", "dim(A,C,d + x)"], "A triangle.")';
const net = 'Graph("W 40 60, F 160 30, U 160 90, S 280 60", "W>F, W>U, W>S")';
const all = gatePrograms(), kinds = CASES.filter((c, i) => CASES.findIndex(x => x.K === c.K) === i);
const FIGS = [["triangle", `root = View([g])\ng = ${geo}`], ["graph", `root = View([g])\ng = ${net}`],
  ["stepper", `root = View([s])\ns = Steps(f, [a])\nf = ${geo}\na = Step("One", "First.")`], ["graph stepper", `root = View([s])\ns = Steps(f, [a])\nf = ${net}\na = Step("One", "First.")`], ...kinds.map(c => [c.K, all[CASES.indexOf(c)]])];
const port = await freePort(), BASE = `http://127.0.0.1:${port}`;
const srv = spawn("python3", [join(ROOT, "server/http_server/serve.py"), String(port)], { stdio: "ignore" });
let browser, failed = 0;
try {
  await serverUp(BASE);
  browser = await launchBrowser(pw);
  for (const root of [16, 32]) for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } }), bad = [];
    await page.route(BASE + "/fig-centre", r => r.fulfill({ contentType: "text/html", body: `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="/client/answer/drill_core/app.css"><link rel="stylesheet" href="/client/cluck/openui_views/views.css">
<style>html{font-size:${root}px}body{margin:0;padding:1rem}</style><body class="ai-skin ai-box">` }));
    await page.goto(BASE + "/fig-centre");
    for (const [name, prog] of FIGS) {
      const m = await page.evaluate(async prog => {
        const V = await import("/client/cluck/openui_views/views.js");
        const h = document.createElement("div"); document.body.replaceChildren(h); V.render(prog, h, {});
        for (let i = 0; i < 300 && !h.querySelector(".vw-fig svg"); i++) await new Promise(r => setTimeout(r, 10));
        const col = h.querySelector(".vw").getBoundingClientRect(), svg = h.querySelector(".vw-fig svg"), b = svg.getBoundingClientRect(), f = svg.parentElement.getBoundingClientRect();   // f = the column the reply text may use (58ch at most)
        return { column: f.width, start: f.left - col.left, wide: b.width, left: b.left - f.left, right: f.right - b.right, title: (svg.parentElement.querySelector(".kf-title")?.getBoundingClientRect().left ?? b.left) - b.left, units: svg.viewBox.baseVal.width };
      }, prog);
      const diagram = kinds.some(c => c.K === name), near = (a, b) => Math.abs(a - b) <= 1;
      const ok = root === 16 ? near(m.wide, Math.min(m.column, m.units / 20 * root)) && near(m.left, m.right)
        : near(m.left, 0) && near(m.wide, diagram ? m.units / 20 * root : m.column);
      if (!ok || !near(m.start, 0) || !near(m.title, 0)) bad.push(`${name} column ${m.column.toFixed(0)} wide ${m.wide.toFixed(0)} left ${m.left.toFixed(0)} right ${m.right.toFixed(0)}`);
    }
    await page.close();
    console.log(`${bad.length ? "FAIL" : "ok"} root ${root}, ${width} wide, ${FIGS.length} figures${bad.map(b => "\n  " + b).join("")}`);
    if (bad.length) failed++;
  }
} finally { await browser?.close(); srv.kill(); }
process.exitCode = failed ? 1 : 0;
