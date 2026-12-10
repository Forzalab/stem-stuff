#!/usr/bin/env node
/* JBEN1 replay bench "lead time": would Jev offer help BEFORE a student opens Cluck by themselves, and how often is that a nag?
   Offline. Input is a hand-copied JSON export (never sent by the page): sessions with events in seconds `t`
   ({ k:"q_open", code, type, mode, tries }, { k:"pick", choice, verdict, tries_left, error } or ms_since_open,
   { k:"cluck_open", auto:false = self-open, tab }, { k:"jev_item", lines } for hint presence), as an array,
   { sessions:[...] }, or JSONL (one session/event per line, merged by session id). bench_seen dump lines
   { s, i, c, l:"+SS.s kind args" } are also accepted (cluck opens there carry no auto → counted unknown).
     node tools/benchmarks/bench_lead.mjs export.json [--owners owners.txt|.json] [--thresholds lead-thresholds.json]
         [--seed N] [--src intent.js] [--out result.json]
   Replay copies bench_seen.mjs --replay (vm-loaded intent.js, lcg dice, pinned clock stepped 1 s, tick()):
   the whole create() decision path (settle() arbiter included) runs with an injected say() (nudge would-show)
   and helpShow() (help modal would-show) recording each would-fire; recorded jev lines are recomputed away.
   A logged export has no pointer/key input between events, so replay feeds only its events (no synthetic input):
   a stall below is exactly "no logged input" for >= the device p75 step (intent p75() per code over all pick
   steps in the export, <4 samples → 45 s fallback, as on the device). Output = TOAST seam only: a would-fire is
   the nudge line / help modal intent.js would show; this bench invents no copy. Metrics per group (owner ids from
   --owners, else a session's owner flag, else student): (a) N_ask items with a self-open after such a stall;
   (b) LEAD led/N_ask + median lead s (self-open − first would-fire before it, same item);
   (c) TOO-EARLY of led items with lead > half the stall; (d) FALSE-FIRE would-fire-before-correct items /
   items solved right with no cluck_open and no jev_item; (e) NEAR n/a (no pointer-region data exists).
   cluck_open rows with no auto field are unknown: never counted self-open, printed how many. */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const SRC = readFileSync(new URL("../../client/cluck/jev_nudges/intent.js", import.meta.url), "utf8");
export const loadJev = (src = SRC) => { const w = { URLSearchParams }; w.window = w; vm.runInNewContext(src, w); return w.__stemJev; };
const P75 = loadJev().p75, DISMISS_S = 10;
const lcg = (s = 1) => () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
const LINES = (f, key) => { const w = {}; w.window = w; vm.runInNewContext(readFileSync(new URL(f, import.meta.url), "utf8"), w); return w[key]; };
const NL = LINES("../../client/resources/texts/nudge-lines.js", "__stemNudgeLines"), SL = LINES("../../client/resources/texts/seen-lines.js", "__stemSeenLines");
const LINE = /^\+(\d+(?:\.\d+)?) {2}(\S+)(?: {2}(.*))?$/;
export const DEFAULT_THRESHOLDS = { lead_min: null, too_early_max: null, false_fire_max: null, note: "DRAFT: Tony sets these" };

/* owners file: JSON array / {owners:[...]} / {ids:[...]}, else whitespace-or-comma ids, # comments ignored */
export function parseOwners(text) {
  const t = String(text).trim();
  try { const d = JSON.parse(t); const xs = Array.isArray(d) ? d : d.owners || d.ids || []; if (xs.length) return new Set(xs.map(String)); } catch { /* text list */ }
  return new Set(t.split("\n").map(l => l.split("#")[0]).join(" ").split(/[\s,]+/).filter(Boolean));
}
const evTime = (e, ctx) => e.t != null ? +e.t : e.sec != null ? +e.sec : e.ms_since_open != null && ctx.qOpenT != null ? ctx.qOpenT + e.ms_since_open / 1000
  : e.ms != null ? e.ms / 1000 : e.at_ms != null ? e.at_ms / 1000 : e.time != null ? +e.time : ctx.lastT || 0;
function dumpEvent(e, m, ctx) { // bench_seen dump line → a normal event; ctx.base accumulates item offsets
  const [, ts, kind, args = ""] = [m[0], +m[1], m[2], m[3] || ""], a = args.split(" ");
  const out = { t: ctx.base + ts, k: kind === "cluck" && a[0] === "open" ? "cluck_open" : kind === "jev" ? "jev_item" : kind, args };
  if (kind === "q_open") [out.code, out.type] = a;
  if (kind === "pick") Object.assign(out, { choice: a[0] === "-" ? "" : a[0], verdict: a[1], tries_left: +( /\btries_left=(\d+)/.exec(args)?.[1]) || undefined, error: /\berr=(\S+)/.exec(args)?.[1] });
  if (kind === "cluck" && a[0] === "open") out.tab = a[1] || "";
  return out;
}
export function normalizeSession(raw, idx = 0) {
  const es = (raw.items ? raw.items.flatMap(it => it.events || it.lines || []) : raw.events || []) ;
  const ctx = { qOpenT: null, lastT: 0, base: 0, lastI: null, lastRel: 0 }, events = [];
  for (const e of es) {
    let ev = e, m = e && typeof e.l === "string" ? LINE.exec(e.l) : null;
    if (m) { if (ctx.lastI !== null && e.i !== ctx.lastI) ctx.base += ctx.lastRel + 1; ctx.lastI = e.i; ctx.lastRel = +m[1]; ev = dumpEvent(e, m, ctx); }
    else {
      const k = String(e.k || e.event || e.kind || e.name || e.type || "").toLowerCase();
      ev = { ...e, k, t: evTime(e, ctx) };
      if (e.tries != null) ev.tries = +e.tries;
    }
    if (ev.k === "q_open") { ctx.qOpenT = ev.t; if (ev.code == null) ev.code = e.c || "?"; }
    ctx.lastT = ev.t; events.push(ev);
  }
  return { id: String(raw.id ?? raw.sid ?? raw.session ?? raw.session_id ?? `s${idx + 1}`), ownerFlag: !!(raw.owner ?? raw.isOwner), events: events.sort((a, b) => a.t - b.t) };
}
export function parseExport(input) {
  let data = input;
  if (typeof input === "string") {
    const t = input.trim();
    data = t.startsWith("[") || t.startsWith("{") ? JSON.parse(t) : t.split("\n").filter(Boolean).flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
  }
  const flat = Array.isArray(data)
    ? data.every(x => x && typeof x === "object" && !Array.isArray(x) && ("events" in x || "items" in x || "id" in x || "sid" in x || "session" in x)) ? data : [{ id: "s1", events: data }]
    : data.sessions || data.exports || (data.events || data.items ? [data] : []);
  const by = new Map();
  for (const [i, raw] of flat.entries()) { const s = normalizeSession(raw, i), old = by.get(s.id); if (old) { old.events.push(...s.events); old.events.sort((a, b) => a.t - b.t); } else by.set(s.id, s); }
  return [...by.values()];
}
export function toItems(session) {
  const items = []; let cur = null;
  for (const e of session.events) {
    if (e.k === "q_open" || !cur) { cur = { idx: items.length, code: e.code || "?", type: e.type, startT: e.t, events: [], picks: [], selfOpen: null, hasCluck: false, hasHint: false, correctT: null, fires: [] }; items.push(cur); }
    if (e.k === "q_open" && e.code) cur.code = e.code;
    cur.events.push(e);
    if (e.k === "pick") { cur.picks.push(e); if (e.verdict === "correct" && cur.correctT == null) cur.correctT = e.t; }
    if (e.k === "cluck_open") { cur.hasCluck = true; if (e.auto === false && !cur.selfOpen) cur.selfOpen = e; }
    if (e.k === "jev_item" || e.k === "jev") cur.hasHint = true;
  }
  return items;
}
export function p75ByCode(sessions) {
  const samples = new Map();
  for (const s of sessions) for (const it of toItems(s)) {
    let prev = it.startT;
    for (const p of it.picks) { const d = p.t - prev; if (d >= 0) { if (!samples.has(it.code)) samples.set(it.code, []); samples.get(it.code).push(d); } prev = p.t; }
  }
  return Object.fromEntries([...samples].map(([c, xs]) => [c, P75(xs, 45)]));
}
const median = xs => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export function replaySession(session, { seed = 1, src } = {}) {
  const J = loadJev(src), fires = []; let t = 0, dismissAt = Infinity, curItem = -1, curCode = "?";
  const j = J.create(() => t * 1000, {}, { rand: lcg(seed), lines: NL, seenLines: SL || { fam: {}, any: [] },
    say: (line, st) => { fires.push({ t, item: curItem, code: curCode, kind: "nudge", via: st }); dismissAt = t + DISMISS_S; return true; },
    title: () => "", helpShow: info => fires.push({ t, item: curItem, code: curCode, kind: "help", via: info.via }) });
  const q = session.events.filter(e => ["q_open", "pick", "cluck_open", "input", "hide", "blur"].includes(e.k)).map(e => ({ ...e }));
  const end = q.length ? q[q.length - 1].t + 60 : 0;
  for (let clock = 0; clock <= end; clock += 1) {
    while (q.length && q[0].t <= clock) {
      const e = q.shift(); t = e.t;
      if (t >= dismissAt) { j.nudgeEnd(false); dismissAt = Infinity; }
      if (e.k === "input") j.input(e.p || "pointerdown");
      else if (e.k === "hide") j.vis(!!e.p);
      else if (e.k === "blur") j.away("blur", !!e.p);
      else { if (e.k === "q_open") { curItem++; curCode = e.code || "?"; } j.ev(e.k, e.k === "pick" ? { choice: e.choice, verdict: e.verdict, tries_left: e.tries_left, error: e.error, families: e.families } : e.k === "cluck_open" ? { auto: e.auto, tab: e.tab } : { code: e.code, type: e.type, mode: e.mode, tries: e.tries }); }
    }
    t = clock;
    if (t >= dismissAt) { j.nudgeEnd(false); dismissAt = Infinity; }
    j.tick();
  }
  return fires;
}
/* pure arithmetic over sessions + would-fires: firesBySession = Map sid→[{t,item(0-based)|i(1-based),kind,via}] (no replay, no timers) */
export function analyzeSessions(sessions, { owners, firesBySession } = {}) {
  const ownerSet = owners instanceof Set ? owners : new Set(owners || []), byId = id => firesBySession instanceof Map ? firesBySession.get(id) : (firesBySession || {})[id];
  const p75 = p75ByCode(sessions), blank = () => ({ sessions: 0, items: 0, N_ask: 0, led: 0, leads: [], tooEarly: 0, falseFireDenom: 0, falseFire: 0, unknownAuto: 0 });
  const G = { owner: blank(), student: blank() };
  for (const s of sessions) {
    const g = G[ownerSet.size ? (ownerSet.has(s.id) ? "owner" : "student") : s.ownerFlag ? "owner" : "student"]; g.sessions++;
    const items = toItems(s), fires = byId(s.id) || [];
    for (const f of fires) { const it = f.item != null ? items[f.item] : f.i != null ? items[f.i - 1] : items.find(x => f.t >= x.startT && (items[x.idx + 1] ? f.t < items[x.idx + 1].startT : true)); if (it) it.fires.push(f); }
    for (const it of items) {
      g.items++;
      for (const e of it.events) if (e.k === "cluck_open" && e.auto === undefined) g.unknownAuto++;
      const lim = p75[it.code] ?? 45;
      if (it.selfOpen) {
        const lastIn = Math.max(it.startT, ...it.events.filter(e => e.t <= it.selfOpen.t && ["q_open", "pick", "input"].includes(e.k)).map(e => e.t));
        const stall = it.selfOpen.t - lastIn;
        if (stall >= lim) {
          g.N_ask++;
          const first = it.fires.filter(f => f.t < it.selfOpen.t && f.t >= it.startT).sort((a, b) => a.t - b.t)[0];
          if (first) { const lead = it.selfOpen.t - first.t; g.led++; g.leads.push(lead); if (lead > stall / 2) g.tooEarly++; }
        }
      }
      if (it.correctT != null && !it.hasCluck && !it.hasHint) { g.falseFireDenom++; if (it.fires.some(f => f.t < it.correctT && f.t >= it.startT)) g.falseFire++; }
    }
  }
  const fin = g => ({ ...g, leads: [...g.leads].sort((a, b) => a - b), leadRate: g.N_ask ? g.led / g.N_ask : null, medianLeadSec: median(g.leads),
    tooEarlyRate: g.led ? g.tooEarly / g.led : null, falseFireRate: g.falseFireDenom ? g.falseFire / g.falseFireDenom : null, NEAR: "n/a" });
  return { owner: fin(G.owner), student: fin(G.student), unknownAuto: G.owner.unknownAuto + G.student.unknownAuto, p75ByCode: p75, NEAR: "n/a" };
}
export function analyzeExport(input, { owners, thresholds, seed = 1, src, firesBySession } = {}) {
  const sessions = Array.isArray(input) && input.length && input[0].events ? input : parseExport(input);
  const fires = firesBySession || new Map(sessions.map((s, i) => [s.id, replaySession(s, { seed: seed + i, src })]));
  return { ...analyzeSessions(sessions, { owners, firesBySession: fires }), thresholds: thresholds || null };
}
const rate = v => v == null ? "n/a" : v.toFixed(2);
const status = (v, th, kind) => th == null || v == null ? "no threshold" : kind === "min" ? (v >= th ? "PASS" : "FAIL") : (v <= th ? "PASS" : "FAIL");
export function formatReport(r, th = DEFAULT_THRESHOLDS) {
  const cell = (v, thv, kind) => `${rate(v)} (${status(v, thv, kind)})`;
  const row = (label, o, s) => `${label.padEnd(16)} ${String(o).padEnd(22)} ${s}`;
  const L = ["lead benchmark: would Jev fire before a self-opened Cluck (and nag?)", row("metric", "owner", "student"),
    row("sessions", r.owner.sessions, r.student.sessions), row("items", r.owner.items, r.student.items),
    row("N_ask", r.owner.N_ask, r.student.N_ask),
    row("LEAD rate", cell(r.owner.leadRate, th.lead_min, "min"), cell(r.student.leadRate, th.lead_min, "min")),
    row("median lead (s)", r.owner.medianLeadSec == null ? "n/a" : r.owner.medianLeadSec.toFixed(1), r.student.medianLeadSec == null ? "n/a" : r.student.medianLeadSec.toFixed(1)),
    row("TOO-EARLY rate", cell(r.owner.tooEarlyRate, th.too_early_max, "max"), cell(r.student.tooEarlyRate, th.too_early_max, "max")),
    row("FALSE-FIRE rate", cell(r.owner.falseFireRate, th.false_fire_max, "max"), cell(r.student.falseFireRate, th.false_fire_max, "max")),
    row("NEAR rate", "n/a", "n/a"),
    `unknown-auto cluck_open rows (no auto field, not counted self-open): ${r.unknownAuto}`,
    `p75 step (s) by code: ${JSON.stringify(r.p75ByCode)}`];
  return L.join("\n") + "\n";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), opt = n => (a.indexOf(n) >= 0 ? a[a.indexOf(n) + 1] : undefined);
  const file = a.find(x => !x.startsWith("--") && ![opt("--owners"), opt("--thresholds"), opt("--seed"), opt("--src"), opt("--out")].includes(x));
  if (!file) { console.error("usage: node tools/benchmarks/bench_lead.mjs export.json [--owners f] [--thresholds f] [--seed N] [--src intent.js] [--out result.json]"); process.exit(2); }
  const thPath = opt("--thresholds") || new URL("./lead-thresholds.json", import.meta.url).pathname;
  let th = DEFAULT_THRESHOLDS;
  try { if (existsSync(thPath)) th = { ...DEFAULT_THRESHOLDS, ...JSON.parse(readFileSync(thPath, "utf8")) }; } catch (e) { console.error(`thresholds: ${e.message}`); process.exit(2); }
  const owners = opt("--owners") ? parseOwners(readFileSync(opt("--owners"), "utf8")) : undefined;
  const result = analyzeExport(readFileSync(file, "utf8"), { owners, thresholds: th, seed: +(opt("--seed") || 1), src: opt("--src") ? readFileSync(opt("--src"), "utf8") : undefined });
  console.log(formatReport(result, th));
  const js = JSON.stringify(result, null, 2);
  if (opt("--out")) { writeFileSync(opt("--out"), js + "\n"); console.log(`JSON -> ${opt("--out")}`); } else console.log(js);
  const fails = [status(result.owner.leadRate, th.lead_min, "min"), status(result.student.leadRate, th.lead_min, "min"),
    status(result.owner.tooEarlyRate, th.too_early_max, "max"), status(result.student.tooEarlyRate, th.too_early_max, "max"),
    status(result.owner.falseFireRate, th.false_fire_max, "max"), status(result.student.falseFireRate, th.false_fire_max, "max")];
  process.exit(fails.includes("FAIL") ? 1 : 0);
}
