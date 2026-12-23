// Smoke / sanity for the BLAST-SCOUR OpenCode usage warning (tools/operations/usage-warn.mjs):
// fake page, fake clock, no network. Verifies marks, cross-PR cache names, speed, error text and CI wiring.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { markOf, evaluate, main, readUsage, USAGE_TIMEOUT_MS, WEEK_MS, ROLLING_MS, FIVE_HOURS_MS } from "../tools/operations/usage-warn.mjs";
import { isVerdict, machineFailures } from "../tools/operations/ci-retry.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, "..");
const NOW = Date.parse("2026-12-22T12:00:00Z");
const ROLL = (o = {}) => ({ status: "ok", percent: 40, resetsAt: new Date(NOW + 4 * 36e5).toISOString(), ...o });
const WEEK = (o = {}) => ({ status: "ok", percent: 40, resetsAt: new Date(NOW + 6 * 864e5).toISOString(), ...o });
const PAGE = (rolling = {}, weekly = {}) => ({ usage: { rolling: ROLL(rolling), weekly: WEEK(weekly), monthly: { status: "ok", percent: 99 } } });
const cache = (key, age = 36e5) => JSON.stringify({ actions_caches: [{ key, created_at: new Date(NOW - age).toISOString() }] });
const go = (page, cachesJson = "", extra = {}) => evaluate({ page, now: NOW, cachesJson, runId: "123", runAttempt: "2", ...extra });

test("AC1 markOf: the five marks only; a jump to 92 is one 90% message; 49 is silent", () => {
  assert.deepEqual([0, 49, 50, 74, 75, 89, 90, 94, 95, 99, 100, 150].map(markOf), [0, 0, 50, 50, 75, 75, 90, 90, 95, 95, 100, 100]);
  assert.deepEqual(go(PAGE({ percent: 92 })), { msg: "OpenCode plan: the 5 hours are past the 90% mark", key: "usage-warn-r90-w0-f0-123-2" });
  assert.deepEqual(go(PAGE({ percent: 40 }, { percent: 92 })), { msg: "OpenCode plan: the week is past the 90% mark", key: "usage-warn-r0-w90-f0-123-2" });
  assert.deepEqual(go(PAGE({ percent: 49 }, { percent: 49 })), { msg: null, key: null });
});

test("AC2 same window+mark inside 5 h is quiet; higher warns; lower is quiet; expiry and reset warn again", () => {
  const old = cache("usage-warn-r0-w90-f0-7-1", 36e5);
  assert.deepEqual(go(PAGE({ percent: 40 }, { percent: 92 }), old), { msg: null, key: null });
  assert.deepEqual(go(PAGE({ percent: 40 }, { percent: 96 }), old), { msg: "OpenCode plan: the week is past the 95% mark", key: "usage-warn-r0-w95-f0-123-2" });
  assert.deepEqual(go(PAGE({ percent: 40 }, { percent: 76 }), old), { msg: null, key: null });
  assert.match(go(PAGE({ percent: 40 }, { percent: 92 }), cache("usage-warn-r0-w90-f0-7-1", FIVE_HOURS_MS)).msg, /week is past the 90% mark/);
  // Weekly reset 1 h ago: an entry from 2 h ago is before the window start and does not count.
  const resetPage = PAGE({ percent: 40 }, { percent: 92, resetsAt: new Date(NOW + WEEK_MS - 36e5).toISOString() });
  assert.equal(go(resetPage, cache("usage-warn-r0-w90-f0-7-1", 2 * 36e5)).key, "usage-warn-r0-w90-f0-123-2");
  // A part with nothing new is 0; an unreadable cache list fails open.
  assert.deepEqual(go(PAGE({ percent: 92 }, { percent: 76 }), cache("usage-warn-r0-w75-f0-7-1")), { msg: "OpenCode plan: the 5 hours are past the 90% mark", key: "usage-warn-r90-w0-f0-123-2" });
  assert.equal(go(PAGE({ percent: 40 }, { percent: 92 }), "unreadable").key, "usage-warn-r0-w90-f0-123-2");
});

test("AC3 one line joins all facts; key carries new marks and fast flag, never blast-scour-v2-", () => {
  const weekFast = WEEK({ percent: 76, resetsAt: new Date(NOW + 0.8 * WEEK_MS).toISOString() });
  const r = go(PAGE({ percent: 92 }, weekFast));
  assert.equal(r.msg, "OpenCode plan: the week is past the 75% mark; the 5 hours are past the 90% mark; at this speed the week is used up before it resets");
  assert.equal(r.key, "usage-warn-r90-w75-f1-123-2");
  assert.equal(r.key.startsWith("blast-scour-v2-"), false);
});

test("AC4 speed: weekly only, 20% elapsed / 25% used / rate > 1.1, invalid reset is quiet but marks work", () => {
  const at = (pct, elapsed) => PAGE({ percent: 40 }, { percent: pct, resetsAt: new Date(NOW + (1 - elapsed) * WEEK_MS).toISOString() });
  assert.match(go(at(25, 0.2)).msg, /at this speed the week is used up before it resets/);
  assert.equal(go(at(24.9, 0.2)).msg, null);
  assert.equal(go(at(25, 0.25)).msg, null);
  assert.doesNotMatch(go(at(90, 0.199)).msg, /at this speed/);
  assert.match(go(at(90, 0.2)).msg, /at this speed/);
  assert.doesNotMatch(go(PAGE({ percent: 100 }, { percent: 40 })).msg, /at this speed/);
  for (const [day, pct] of [[2, 29], [3, 43], [4, 58], [5, 72], [5, 78], [6, 86]]) {
    assert.doesNotMatch(go(at(pct, day / 7)).msg || "", /at this speed/, `day ${day}/${pct} is silent at 1.1`);
  }
  for (const [day, pct] of [[2, 40], [5, 84]]) {
    assert.match(go(at(pct, day / 7)).msg, /at this speed/, `day ${day}/${pct} speaks at 1.1`);
  }
  for (const resetsAt of [undefined, "nope", new Date(NOW - 1000).toISOString(), new Date(NOW + WEEK_MS + 1000).toISOString()]) {
    const r = go(PAGE({ percent: 40 }, { percent: 90, resetsAt }));
    assert.match(r.msg, /week is past the 90% mark/);
    assert.doesNotMatch(r.msg, /at this speed/);
  }
  // A weekly reset exactly 7 days out is still computed (elapsed 0), not "more than 7 days away".
  const edge = go(PAGE({ percent: 40 }, { percent: 90, resetsAt: new Date(NOW + WEEK_MS).toISOString() }));
  assert.match(edge.msg, /week is past the 90% mark/);
  // The fast flag has its own 5 h memory.
  const fastOnly = at(30, 0.2);
  assert.deepEqual(go(fastOnly, cache("usage-warn-r0-w0-f1-7-1")), { msg: null, key: null });
  assert.deepEqual(go(fastOnly, cache("usage-warn-r0-w0-f1-7-1", FIVE_HOURS_MS)), {
    msg: "OpenCode plan: at this speed the week is used up before it resets", key: "usage-warn-r0-w0-f1-123-2",
  });
});

test("AC5 failures and partial pages say cannot see, never 0% or fine; timeout is 10 s; crash exits 0", async () => {
  assert.deepEqual(evaluate({ page: null, now: NOW, cachesJson: "", runId: "1", runAttempt: "1" }), {
    msg: "cannot see the OpenCode usage", key: null,
  });
  assert.deepEqual(go(PAGE({ percent: 92 }, { status: "limited", percent: 10 })), {
    msg: "OpenCode plan: the 5 hours are past the 90% mark; cannot see the week", key: "usage-warn-r90-w0-f0-123-2",
  });
  assert.deepEqual(go(PAGE({ status: "limited", percent: 10 }, { percent: 92 })), {
    msg: "OpenCode plan: the week is past the 90% mark; cannot see the 5 hours", key: "usage-warn-r0-w90-f0-123-2",
  });
  assert.match(go(PAGE({ status: "limited" }, { percent: null })).msg, /cannot see the OpenCode usage/);
  assert.equal(USAGE_TIMEOUT_MS, 10000);
  const env = { OPENCODE_API_KEY: "SECRET_KEY" };
  const badFetches = [
    async () => { throw new Error("down"); },
    async () => ({ ok: false, status: 503, text: async () => "nope" }),
    async () => ({ ok: true, text: async () => "not json" }),
    async () => ({ ok: true, text: async () => JSON.stringify({ nope: true }) }),
    async (url, opts) => new Promise((_, rej) => opts.signal.addEventListener("abort", () => rej(new Error("aborted")))),
  ];
  for (const fetchFn of badFetches) {
    const page = await readUsage({ env, fetchFn, timeoutMs: 10 });
    const r = evaluate({ page, now: NOW, cachesJson: "", runId: "1", runAttempt: "1" });
    assert.match(r.msg, /cannot see the OpenCode usage/);
    assert.doesNotMatch(r.msg, /0%|\bfine\b/i);
    assert.equal(r.key, null);
  }
  // Auth shape, one warning line, no key leak, and never the exact percent (only the five marks).
  const out = [], call = {};
  const fetchFn = async (url, opts) => { call.url = url; call.opts = opts; return { ok: true, text: async () => JSON.stringify(PAGE({ percent: 92.7 }, { percent: 40 })) }; };
  const rc = await main({ env: { ...env, GITHUB_RUN_ID: "1", GITHUB_RUN_ATTEMPT: "1" }, fetchFn, now: NOW, stdout: (s) => out.push(s) });
  assert.equal(rc, 0);
  assert.deepEqual(out, ["::warning::OpenCode plan: the 5 hours are past the 90% mark"]);
  assert.equal(call.url, "https://opencode.ai/inference/go/v1/usage");
  assert.equal(call.opts.method, "GET");
  assert.equal(call.opts.headers.Authorization, "Bearer SECRET_KEY");
  assert.ok(call.opts.signal);
  assert.equal(out.join("\n").includes("SECRET_KEY"), false);
  const printed = out.join("\n").match(/\d+(?:\.\d+)?%/g) || [];
  assert.ok(printed.length > 0 && printed.every(p => ["50%", "75%", "90%", "95%", "100%"].includes(p)), `non-mark percent printed: ${printed}`);
  // A crash inside main stays exit 0 and still emits at most one line.
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "usage-warn-"));
  try {
    const blocker = path.join(d, "file-as-dir");
    fs.writeFileSync(blocker, "not a directory");
    const out2 = [];
    const crashed = await main({ env: { ...env, USAGE_WARN_CACHE_DIR: blocker, GITHUB_RUN_ID: "1", GITHUB_RUN_ATTEMPT: "1" }, fetchFn, now: NOW, stdout: (s) => out2.push(s) });
    assert.deepEqual([crashed, out2], [0, ["::warning::OpenCode plan: the 5 hours are past the 90% mark"]]);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  const p = spawnSync(process.execPath, [path.join(ROOT, "tools/operations/usage-warn.mjs")], { env: { ...process.env, OPENCODE_API_KEY: "" }, encoding: "utf8" });
  assert.equal(p.status, 0);
  assert.match(p.stdout, /^::warning::cannot see the OpenCode usage\n$/);
});

test("cache save output: key output, marker file and one small file; base-tip CI step is last, warning-only, no new permission/secret", async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "usage-warn-out-"));
  try {
    const outFile = path.join(d, "out"), cacheDir = path.join(d, "cache"), out = [];
    fs.writeFileSync(outFile, "");
    const fetchFn = async () => ({ ok: true, text: async () => JSON.stringify(PAGE({ percent: 92 }, { percent: 40 })) });
    const rc = await main({ env: { OPENCODE_API_KEY: "k", GITHUB_OUTPUT: outFile, USAGE_WARN_CACHE_DIR: cacheDir, USAGE_WARN_CACHES_JSON: "", GITHUB_RUN_ID: "123", GITHUB_RUN_ATTEMPT: "2" }, fetchFn, now: NOW, stdout: (s) => out.push(s) });
    assert.equal(rc, 0);
    assert.deepEqual(out, ["::warning::OpenCode plan: the 5 hours are past the 90% mark"]);
    assert.equal(fs.readFileSync(outFile, "utf8"), "key=usage-warn-r90-w0-f0-123-2\n");
    assert.deepEqual(fs.readdirSync(cacheDir), ["usage-warn.txt"]);
    assert.ok(fs.statSync(path.join(cacheDir, "usage-warn.txt")).size < 100);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  const yml = fs.readFileSync(path.join(ROOT, ".github/workflows/tests.yml"), "utf8");
  const job = yml.slice(yml.indexOf("\n  blast-scour:"), yml.indexOf("\n  figure-relative:"));
  const usageAt = job.indexOf("- id: usage\n"), saveAt = job.indexOf("uses: actions/cache/save@v4", usageAt);
  assert.ok(usageAt > 0 && saveAt > usageAt, "usage step and cache save step present");
  const saveStepStart = job.lastIndexOf("\n      - ", saveAt), warn = job.slice(usageAt, saveStepStart), save = job.slice(saveStepStart);
  for (const marker of ["--pr \"$PR\" --check", "blast-scour STOPPED (see the scour step)", "scour unavailable (see the scour step"]) {
    assert.ok(job.indexOf(marker) > 0 && job.indexOf(marker) < usageAt, `${marker} stays before the warning step`);
  }
  assert.ok(job.trimEnd().endsWith("key: ${{ steps.usage.outputs.key }}"), "cache save is the last step");
  assert.match(warn, /if: always\(\) && steps\.gate\.outputs\.run == 'true' && \(steps\.scour\.outcome == 'success' \|\| steps\.scour\.outcome == 'failure'\)/);
  assert.match(warn, /continue-on-error: true/);
  assert.ok(warn.includes('git rev-parse --verify -q "origin/$BASE_REF^{commit}" || echo "$BASE_SHA"'));
  assert.ok(warn.includes('git show "$GATE_SHA:tools/operations/usage-warn.mjs"'));
  assert.match(warn, /usage warning is not on the base ref yet: skipped.*exit 0/);
  assert.match(warn, /repos\/\$REPO\/actions\/caches\?key=usage-warn-&sort=created_at&direction=desc&per_page=100/);
  assert.match(warn, /USAGE_WARN_CACHES_JSON="\$\(timeout 10 gh api "repos\/\$REPO\/actions\/caches/);
  assert.match(warn, /USAGE_WARN_CACHES_JSON=.*\|\| echo unreadable/);
  assert.equal((warn.match(/timeout-minutes: 2/g) || []).length, 1, "usage step has timeout-minutes: 2");
  assert.match(save, /timeout-minutes: 2/);
  assert.equal((save.match(/timeout-minutes: 2/g) || []).length, 1, "save step has timeout-minutes: 2");
  assert.match(warn, /export USAGE_WARN_CACHES_JSON/);
  assert.match(warn, /USAGE_WARN_CACHE_DIR=.*usage-warn-cache/);
  assert.match(warn, /node "\$RUNNER_TEMP\/gate\/usage-warn\.mjs"/);
  assert.match(save, /if: always\(\) && steps\.usage\.outputs\.key != ''/);
  assert.match(save, /continue-on-error: true/);
  assert.match(save, /uses: actions\/cache\/save@v4/);
  assert.match(save, /path: \$\{\{ runner\.temp \}\}\/usage-warn-cache/);
  assert.match(save, /key: \$\{\{ steps\.usage\.outputs\.key \}\}/);
  assert.match(job, /permissions: \{ pull-requests: read, contents: read, actions: read \}/);
  const secs = [...new Set([...job.matchAll(/secrets\.([A-Z0-9_]+)/g)].map(m => m[1]))].sort();
  assert.deepEqual(secs, ["ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "OPENCODE_API_KEY"]);
});

test("AC7 ci-retry does not take the usage warning line for a verdict or a machine-failure marker", () => {
  const warning = '2026-12-22T12:00:00Z ::warning::OpenCode plan: the week is past the 75% mark\n';
  const blocked = "2026-12-22T12:00:01Z blast-scour: BLOCKED, 2 problem(s)\n";
  assert.equal(isVerdict(warning), false);
  assert.equal(isVerdict(warning + blocked), true);
  assert.deepEqual(machineFailures([{ name: "blast-scour", log: warning + blocked }, { name: "all", log: warning }]), []);
  assert.equal(isVerdict(warning + "2026-12-22T12:00:01Z blast-scour: scour unavailable\n"), false);
});
