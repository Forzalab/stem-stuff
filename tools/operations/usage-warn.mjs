#!/usr/bin/env node
// Warning-only OpenCode Go plan usage line for the blast-scour CI job (fake page/clock tests; no imports from blast-scour.mjs).
// One yellow line joins new facts; exit 0 always; never prints the exact percent or key.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const MARKS = [50, 75, 90, 95, 100];
export const ROLLING_MS = 5 * 36e5;          // the rolling window = 5 hours
export const WEEK_MS = 7 * 24 * 36e5;       // the weekly reset window = 7 days
export const FIVE_HOURS_MS = ROLLING_MS;    // remember a mark or speed fact for 5 hours
export const USAGE_TIMEOUT_MS = 10000;      // hard 10 s timeout on GET /usage
export const SPEED_AFTER_ELAPSED = 0.2;     // ignore the first 20% of the week: a fresh window makes no noise
export const SPEED_FROM_USED = 25;          // from 25% used on: tiny usage cannot be "too fast"
export const SPEED_OVER = 1.1;              // whole-number page: 72% on day 5/7 is ordinary; 1.1 speaks ~15 h before reset
const BASE_URL = "https://opencode.ai/inference/go/v1";
const KEY_RE = /^usage-warn-r(\d+)-w(\d+)-f([01])-(\d+)-(\d+)$/;

export function markOf(percent) {
  if (typeof percent !== "number" || !Number.isFinite(percent) || percent < 0) return 0;
  let mark = 0;
  for (const m of MARKS) if (percent >= m) mark = m;
  return mark;
}

export function windowOf(win, now, duration) {
  const ok = !!(win && win.status === "ok" && typeof win.percent === "number" && Number.isFinite(win.percent) && win.percent >= 0);
  if (!ok) return { ok: false, mark: 0, start: null, speed: false };
  const reset = Date.parse(win.resetsAt);
  const resetOk = Number.isFinite(reset) && reset > now && reset - now <= duration;
  const start = resetOk ? reset - duration : null;
  const elapsed = resetOk ? (now - start) / duration : null;
  const speed = resetOk && win.percent >= SPEED_FROM_USED && elapsed >= SPEED_AFTER_ELAPSED && (win.percent / 100) / elapsed > SPEED_OVER;
  return { ok: true, mark: markOf(win.percent), start, speed };
}

function parseCaches(cachesJson) {
  try {
    const j = typeof cachesJson === "string" ? JSON.parse(cachesJson) : cachesJson;
    if (!j || !Array.isArray(j.actions_caches)) return [];
    const out = [];
    for (const c of j.actions_caches) {
      const m = KEY_RE.exec((c && c.key) || ""), at = Date.parse(c && c.created_at);
      if (m && Number.isFinite(at)) out.push({ r: Number(m[1]), w: Number(m[2]), f: Number(m[3]), at });
    }
    return out;
  } catch { return []; }
}

function seen(entries, kind, value, now, start) {
  return entries.some(e => {
    if (now - e.at >= FIVE_HOURS_MS) return false;
    if (start !== null && e.at < start) return false;
    return kind === "f" ? e.f === 1 : e[kind] >= value;
  });
}

export function evaluate({ page, now, cachesJson, runId = "0", runAttempt = "1" } = {}) {
  const usage = page && page.usage, roll = windowOf(usage && usage.rolling, now, ROLLING_MS), week = windowOf(usage && usage.weekly, now, WEEK_MS);
  if (!roll.ok && !week.ok) return { msg: "cannot see the OpenCode usage", key: null };
  const entries = parseCaches(cachesJson);
  const r = roll.ok && roll.mark > 0 && !seen(entries, "r", roll.mark, now, roll.start) ? roll.mark : 0;
  const w = week.ok && week.mark > 0 && !seen(entries, "w", week.mark, now, week.start) ? week.mark : 0;
  const f = week.ok && week.speed && !seen(entries, "f", 1, now, week.start) ? 1 : 0;
  const bits = [];
  if (w) bits.push(`the week is past the ${w}% mark`);
  if (r) bits.push(`the 5 hours are past the ${r}% mark`);
  if (f) bits.push("at this speed the week is used up before it resets");
  if (!roll.ok) bits.push("cannot see the 5 hours");
  if (!week.ok) bits.push("cannot see the week");
  const rid = String(runId).replace(/\D/g, "") || "0", attempt = String(runAttempt).replace(/\D/g, "") || "1";
  return {
    msg: bits.length ? `OpenCode plan: ${bits.join("; ")}` : null,
    key: r || w || f ? `usage-warn-r${r}-w${w}-f${f}-${rid}-${attempt}` : null,
  };
}

export async function readUsage({ fetchFn = globalThis.fetch, env = process.env, timeoutMs = USAGE_TIMEOUT_MS } = {}) {
  const key = env.OPENCODE_API_KEY;
  if (!key || typeof fetchFn !== "function") return null;
  const ctrl = new AbortController();
  let timer;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => { ctrl.abort(); reject(new Error("timeout")); }, timeoutMs);
    });
    const r = await Promise.race([
      fetchFn(`${env.SCOUR_BASE_URL || BASE_URL}/usage`, { method: "GET", headers: { Authorization: `Bearer ${key}` }, signal: ctrl.signal }),
      timeout,
    ]);
    if (!r || !r.ok) return null;
    return JSON.parse(await r.text());
  } catch { return null; }
  finally { clearTimeout(timer); }
}

export async function main({ env = process.env, fetchFn = globalThis.fetch, now = Date.now(), stdout = console.log } = {}) {
  let emitted = false;
  try {
    const page = await readUsage({ fetchFn, env });
    const t = typeof now === "function" ? now() : now;
    const { msg, key } = evaluate({ page, now: t, cachesJson: env.USAGE_WARN_CACHES_JSON, runId: env.GITHUB_RUN_ID, runAttempt: env.GITHUB_RUN_ATTEMPT });
    if (msg) { stdout(`::warning::${msg}`); emitted = true; }
    if (key) {
      if (env.USAGE_WARN_CACHE_DIR) {
        fs.mkdirSync(env.USAGE_WARN_CACHE_DIR, { recursive: true });
        fs.writeFileSync(path.join(env.USAGE_WARN_CACHE_DIR, "usage-warn.txt"), "usage warning\n");
      }
      if (env.GITHUB_OUTPUT) fs.appendFileSync(env.GITHUB_OUTPUT, `key=${key}\n`);
    }
    return 0;
  } catch {
    if (!emitted) { try { stdout("::warning::cannot see the OpenCode usage"); } catch {} }
    return 0;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = 0;
  main().catch(() => { try { console.log("::warning::cannot see the OpenCode usage"); } catch {} }).finally(() => { process.exitCode = 0; });
}
