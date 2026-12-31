// Browser choice for the WebKit lane (G6.1). Default = `pw.chromium.launch(opts)` with the live host closed (below); the engine changes only by env.
//   PW_BROWSER=webkit        launch that engine instead (chromium-only launch args are dropped for the others)
//   PW_FORCE_FALLBACK=1      every context gets an init script making CSS.supports() answer false for text-box-trim / field-sizing,
//                            so the JS fallbacks (e.g. explain-box.js) run on an engine that has the feature. CSS @supports blocks are not affected.
//   reducedMotion (CI-ARCH D0): every newContext/newPage defaults to reducedMotion "reduce" (no animation to wait out).
//                            A spec that tests motion opts out with launchBrowser(pw, { motion: true, ... }); a context that
//                            passes reducedMotion itself keeps its own value.
//                            PW_MOTION=1 turns the default off for a whole run.
//   youtube (CI flake): every newContext/newPage defaults to aborting YouTube (youtube / ytimg / googlevideo), so no real player
//                            loads and takes the focus. Opt out with launchBrowser(pw, { youtube: true }); PW_YOUTUBE=1 for a whole run.
//   jev (JEV-DET 1): every newContext/newPage defaults to Jev OFF (init script: localStorage stem-jev=0 when unset), so no spec
//                            rolls live nudge/help dice (intent.js returns early). A spec that tests Jev opts in with
//                            launchBrowser(pw, { jev: true }) and pins its own rolls (__stemJevRand / __stemHelpRand). PW_JEV=1 = off for a whole run.
//                            JEV-DET 2: jev also per context: browser.newContext({ jev, ... }) / newPage({ jev }) beats the browser value.
//                            jev: <number> = Jev on with seeded dice (window.__stemDice, mulberry32): the whole scenario replays.
//   keyhint: every newContext/newPage defaults to the one-time "key moved" toast already seen (init script: localStorage stem-key-moved-1=1
//                            when unset and the device is not new), so it never queues ahead of the toast a spec waits for. tests/key-moved-hint.smoke.mjs opts in with
//                            launchBrowser(pw, { keyhint: true }), or per context (newContext({ keyhint: true })): a spec that needs a NEW device
//                            (no stem-* key at first load, the onboarding rows of ux-flows) opts out the same way.
//   ui (TQ-F203BB): a spec named in tests/v7-specs.json opens every page as ui-v7, the look of the live host. The list is short-lived: the specs
//                            move over in three PRs, the last one makes v7 the default of the app itself and takes the list out. A spec of the OLD
//                            look says so: launchBrowser(pw, { ui: "off" }), or per context (newContext({ ui: "off" })). Both: init script,
//                            localStorage stem-ui when unset, so ?ui= on one page still wins.
//   PW_TRACE=0 (CI-ARCH E)   turns the event trace off. Default on: every context is recorded (tests/lib/trace.mjs) and a spec's
//                            FAIL line gets the last page events under it. Read-only for the page.
//   live host (no way out): no browser started here reaches *.vercel.app. Chromium maps those names to a closed local port and starts
//                            without the proxy names in its environment (behind a proxy the proxy looks the name up, not the browser);
//                            youtube: true / PW_YOUTUBE=1 keeps the proxy and adds a route instead, as webkit / firefox always do.
//                            context.request runs in node: dns.lookup refuses those hosts. A `proxy` option throws.
//                            A failed request to such a host prints "LIVE-HOST blocked <url>". A raw launch uses LIVE_CLOSED_ARGS + liveClosedEnv().
import dns from "node:dns";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { syncBuiltinESMExports } from "node:module";
import { traceContext } from "./lib/trace.mjs";
export const BROWSER = process.env.PW_BROWSER || "chromium";
const MOTION = process.env.PW_MOTION === "1";
const YOUTUBE = process.env.PW_YOUTUBE === "1";
const JEV = process.env.PW_JEV === "1";
/* try: about:blank / opaque frames throw on localStorage. ?jev=1 still turns it on (intent.js removes the key after this runs) */
const JEV_OFF = `(() => { try { if (localStorage.getItem("stem-jev") === null) localStorage.setItem("stem-jev", "0"); } catch {} })();`;
const JEV_SEED = s => `(() => { let a = ${s >>> 0}; window.__stemDice = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();`;   // mulberry32
/* the jev init script for a context: off, seeded, or none (live dice) */
const jevInit = (ctxJev, browserJev) => { const j = JEV || (ctxJev ?? browserJev); return !j ? JEV_OFF : typeof j === "number" ? JEV_SEED(j) : null; };
/* only on a device that already has a stem-* key (the Jev-off init runs first): a NEW device (no stem-* key at first load: the onboarding rows,
   their Jev is seeded so no stem-jev key) stays new, so the onboarding notes still show */
const KEYHINT_SEEN = `(() => { try { if (localStorage.getItem("stem-key-moved-1") === null && Object.keys(localStorage).some(k => k.startsWith("stem-"))) localStorage.setItem("stem-key-moved-1", "1"); } catch {} })();`;
const uiInit = look => `(() => { try { if (localStorage.getItem("stem-ui") === null) localStorage.setItem("stem-ui", "${look}"); } catch {} })();`;
const HOST_UI = JSON.parse(readFileSync(new URL("./v7-specs.json", import.meta.url), "utf8")).includes(basename(process.argv[1] || "")) ? "v7" : null;   // null = as the host says
const YT_ROUTE = /youtube|ytimg|googlevideo/;
/* an aborted iframe lands on an opaque chrome-error page, where scripts reading localStorage throw "Access is denied" (mc-bento pageerror):
   a frame gets an empty page from the youtube origin instead; a picture gets a 1x1 picture (the still pictures of the video tiles);
   scripts and media are aborted */
const YT_GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
const ytStub = r => { const t = r.request().resourceType(); return t === "document" ? r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><body></body>" }) : t === "image" ? r.fulfill({ status: 200, contentType: "image/gif", body: YT_GIF }) : r.abort(); };
export const blockYouTube = async ctx => { if (!YOUTUBE) await ctx.route(YT_ROUTE, ytStub); };   // for raw-launch specs: the same YouTube route on a context (last-added route runs first); PW_YOUTUBE=1 keeps the real YouTube here too
const FALLBACK = process.env.PW_FORCE_FALLBACK === "1";
const INIT = `(() => { const s = CSS.supports.bind(CSS), no = /^(text-box-trim|text-box-edge|text-box|field-sizing)\\b/;
  CSS.supports = function (a, b) { return no.test(String(a).trim()) ? false : b === undefined ? s(a) : s(a, b); }; })();`;
const RULES = "--host-resolver-rules=";
export const LIVE_CLOSED_ARGS = [RULES + "MAP vercel.app 127.0.0.1:9,MAP *.vercel.app 127.0.0.1:9,MAP *.vercel.app. 127.0.0.1:9"];
const isLiveHost = h => /(^|\.)vercel\.app\.?$/i.test(h || "");
const hostOf = u => { try { return new URL(u).hostname; } catch { return ""; } };
/* one --host-resolver-rules switch: ours first (the first matching rule wins), then the caller's own */
const closedArgs = (args = []) => [...args.filter(a => !a.startsWith(RULES)), [LIVE_CLOSED_ARGS[0], ...args.filter(a => a.startsWith(RULES)).map(a => a.slice(RULES.length))].join(",")];
export const liveClosedEnv = (env = process.env) => Object.fromEntries(Object.entries(env).filter(([k]) => !/^(https?|all)_proxy$/i.test(k)));
const noProxy = o => { if (o && o.proxy) throw new Error("pw-browser: a `proxy` option would let the browser reach the live site (*.vercel.app); tests talk to localhost only"); };
const refused = h => Object.assign(new Error(`getaddrinfo ENOTFOUND ${h} (LIVE-HOST blocked: tests never reach the live site)`), { code: "ENOTFOUND", hostname: h });
const guard = (obj, fail) => {   // dns.lookup / dns.promises.lookup, keeping the symbols util.promisify reads
  const real = obj.lookup, f = function (host, ...a) { return isLiveHost(host) ? fail(host, a) : real.call(this, host, ...a); };
  for (const s of Object.getOwnPropertySymbols(real)) f[s] = real[s];
  obj.lookup = f;
};
guard(dns, (h, a) => { process.nextTick(a[a.length - 1], refused(h)); return {}; });
guard(dns.promises, h => Promise.reject(refused(h)));
syncBuiltinESMExports();
const watched = new WeakSet();
async function closeLive(ctx, route) {   // newPage goes through newContext: once per context
  if (watched.has(ctx)) return;
  watched.add(ctx);
  ctx.on("requestfailed", r => { if (isLiveHost(hostOf(r.url()))) process.stderr.write(`LIVE-HOST blocked ${r.url()}\n`); });
  if (route) await ctx.route(u => isLiveHost(u.hostname), r => r.abort());
}
export async function launchBrowser(pw, opts = {}, engine = BROWSER) {
  const { motion, youtube, jev, keyhint, ui, ...lo } = opts;
  const keepYt = YOUTUBE || youtube;
  noProxy(lo);
  const env = keepYt ? {} : { env: liveClosedEnv(lo.env) };
  const b = await pw[engine].launch(engine === "chromium" ? { ...lo, args: closedArgs(lo.args), ...env } : env);
  const route = keepYt || engine !== "chromium";
  if (!MOTION && !motion) for (const k of ["newContext", "newPage"]) {
    const f = b[k].bind(b);
    b[k] = (o = {}, ...a) => f({ reducedMotion: "reduce", ...o }, ...a);
  }
  if (FALLBACK) {
    const nc = b.newContext.bind(b);
    b.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(INIT); return c; };
  }
  const nc = b.newContext.bind(b), np = b.newPage.bind(b);
  // route before the context is handed back: a spec's own youtube route is registered later, and Playwright runs the LAST
  // matching route first, so a spec stub still wins.
  // jev is ours, never handed to Playwright
  b.newContext = async ({ jev: cj, keyhint: ck, ui: cu, ...o } = {}, ...a) => { noProxy(o); const c = await nc(o, ...a); await closeLive(c, route); const js = jevInit(cj, jev); if (js) await c.addInitScript(js); if (!(ck ?? keyhint)) await c.addInitScript(KEYHINT_SEEN); if (cu ?? ui ?? HOST_UI) await c.addInitScript(uiInit(cu ?? ui ?? HOST_UI)); if (!keepYt) await c.route(YT_ROUTE, ytStub); return traceContext(c); };
  b.newPage = async ({ jev: cj, keyhint: ck, ui: cu, ...o } = {}, ...a) => { noProxy(o); const p = await np(o, ...a), js = jevInit(cj, jev); await closeLive(p.context(), route); if (js) await p.context().addInitScript(js); if (!(ck ?? keyhint)) await p.context().addInitScript(KEYHINT_SEEN); if (cu ?? ui ?? HOST_UI) await p.context().addInitScript(uiInit(cu ?? ui ?? HOST_UI)); if (!keepYt) await p.context().route(YT_ROUTE, ytStub); await traceContext(p.context()); return p; };
  return b;
}
