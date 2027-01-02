// RED (ticket 09, PR 4 / STEP B): the retry-once + attempt-colour logic, plus the ship-gate yellow
// rule. Fails today because tools/operations/ci-retry.mjs does not exist yet — every import below errors until
// the coder writes the module with this exact surface:
//   export function attemptOf(run)      // run_attempt ?? attempt ?? 1  (normalized to a number)
//   export function attemptColor(run)   // "green" | "yellow" | "red"
//   export function shouldRetry(run)    // boolean (failure|timed_out on attempt 1 only)
// and tools/operations/ci-gate.mjs pickGreen must exclude any run whose attemptColor !== "green".
// No network, no GitHub: every function is pure.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { attemptOf, attemptColor, shouldRetry, machineFailures, isVerdict } from "../tools/operations/ci-retry.mjs";
import { pickGreen } from "../tools/operations/ci-gate.mjs";

// --- attemptOf: read the attempt number, never assume 1 -----------------------------
// SOURCE of the two field names: the runs list API calls it `run_attempt` (ship.yml:71 reads it),
// while `gh run list --json attempt` (tools/operations/batch.sh:177) calls it `attempt`. Both mean the same
// thing. attemptOf normalizes both; missing = first attempt.
test("attemptOf reads run_attempt or attempt, defaults to 1", () => {
  assert.equal(attemptOf({ run_attempt: 2 }), 2, "run_attempt (runs API) is the attempt");
  assert.equal(attemptOf({ attempt: 2 }), 2, "attempt (gh run list) is the attempt");
  assert.equal(attemptOf({}), 1, "missing attempt is a first attempt, never assumed otherwise");
  assert.equal(attemptOf({ run_attempt: 1, attempt: 9 }), 1,
    "INTENT: run_attempt wins over attempt (a literal-but-wrong `r.attempt ?? r.run_attempt` order would return 9 here)");
});

// --- attemptColor: green / yellow / red matches tools/operations/batch.sh:184-186 -----------------
test("attemptColor: success on attempt 1 is green, success on attempt>=2 is yellow", () => {
  // SOURCE tools/operations/batch.sh:184 `elif [ "$co" = success ] && [ "$at" -eq 1 ]; then state=green`
  assert.equal(attemptColor({ conclusion: "success", run_attempt: 1 }), "green");
  // SOURCE tools/operations/batch.sh:185 `elif [ "$co" = success ]; then state=yellow` (attempt >= 2)
  assert.equal(attemptColor({ conclusion: "success", run_attempt: 2 }), "yellow");
  assert.equal(attemptColor({ conclusion: "success", attempt: 2 }), "yellow",
    "INTENT: the `attempt` field (batch.sh) and `run_attempt` (runs API) must both read yellow; a "
    + "literal-but-wrong port that only reads one field name would call this green");
});

test("attemptColor: anything not success is red (loop over all non-success conclusions)", () => {
  // SOURCE tools/operations/batch.sh:186 `else state=red`. Loop over ALL non-success conclusions:
  for (const c of ["failure", "timed_out", "cancelled", "action_required", "neutral", "skipped", null, undefined]) {
    assert.equal(attemptColor({ conclusion: c, run_attempt: 1 }), "red",
      `conclusion ${String(c)} must be red, not green/yellow`);
  }
});

// --- shouldRetry: a failed run retries exactly once ----------------------------------
test("shouldRetry: failure or timed_out on attempt 1 retries; attempt >=2 never retries", () => {
  // SOURCE R4 (SPEC-PR3.md §4): retry ONCE. Loop over the two retryable conclusions:
  for (const c of ["failure", "timed_out"]) {
    assert.equal(shouldRetry({ conclusion: c, run_attempt: 1 }), true, `${c} on attempt 1 retries`);
    assert.equal(shouldRetry({ conclusion: c, run_attempt: 2 }), false, `${c} on attempt 2 does NOT retry again`);
    assert.equal(shouldRetry({ conclusion: c, attempt: 1 }), true,
      `INTENT: the batch.sh ` + "`attempt`" + ` field must also read (a literal-but-wrong port that only reads run_attempt returns false)`);
  }
});

test("shouldRetry: success and cancelled never retry (loop over the excluded set)", () => {
  // SOURCE: cancelled is deliberate (M5 never cancels, so a cancelled run is a manual decision);
  // success has nothing to retry. Loop over ALL excluded conclusions:
  for (const c of ["success", "cancelled", "action_required", "neutral", "skipped", null, undefined]) {
    assert.equal(shouldRetry({ conclusion: c, run_attempt: 1 }), false,
      `conclusion ${String(c)} must NOT retry`);
  }
});

// --- the ship gate refuses a yellow (attempt >= 2 is read, not assumed) -----------------
// STALE-STATE: a newer success that only happened on a rerun must not hide an older first-attempt
// green. pickGreen must READ run_attempt (not assume every success is attempt 1).
test("pickGreen: a yellow (success on attempt 2) is never the green anchor (STALE-STATE)", () => {
  const runs = [
    { head_branch: "main", head_sha: "oldgreen", conclusion: "success", event: "push", status: "completed", run_attempt: 1, created_at: "2026-11-07T00:00:00Z" },
    { head_branch: "main", head_sha: "yellow1", conclusion: "success", event: "push", status: "completed", run_attempt: 2, created_at: "2026-11-09T00:00:00Z" },
  ];
  const g = pickGreen(runs, "yellow1");
  assert.equal(g.sha, "oldgreen",
    "the attempt-2 success is yellow and must not win over the older attempt-1 green (ship refuses yellow, SPEC-PR3.md §6)");
  assert.equal(g.kind, "full");
});

test("pickGreen: a yellow run alone is not enough to ship (no green anchor)", () => {
  // INTENT: a literal-but-wrong pickGreen that only checks `conclusion === "success"` (ignores
  // run_attempt) would return this yellow as the anchor; the contract is attempt 1 only.
  const runs = [
    { head_branch: "main", head_sha: "yellow2", conclusion: "success", event: "push", status: "completed", run_attempt: 2, created_at: "2026-11-09T00:00:00Z" },
  ];
  assert.equal(pickGreen(runs, "yellow2"), null,
    "a run that only passed on a rerun must not anchor a ship");
});

test("pickGreen: a first-attempt success is still green (run_attempt 1 is not excluded)", () => {
  const runs = [
    { head_branch: "main", head_sha: "green1", conclusion: "success", event: "push", status: "completed", run_attempt: 1, created_at: "2026-11-09T00:00:00Z" },
  ];
  assert.deepEqual(pickGreen(runs, "green1"), { sha: "green1", kind: "full", created_at: "2026-11-09T00:00:00Z" },
    "attempt 1 stays a green anchor");
});

test("shouldRetry: a failure run with 0 failed jobs (workflow-file error) is not retried; >=1 failed job still is", () => {
  assert.equal(shouldRetry({ conclusion: "failure", run_attempt: 1 }, "", 0), false);
  assert.equal(shouldRetry({ conclusion: "failure", run_attempt: 1 }, "", 1), true);
  assert.equal(shouldRetry({ conclusion: "startup_failure", run_attempt: 1 }, "", 0), false);
  assert.equal(shouldRetry({ conclusion: "cancelled", run_attempt: 1 }, "", 2), false);
});

// --- a gate that finished and said no is not a machine failure (#925: findings were rerun, 7 chunks read twice) ---
const T = "2026-12-22T06:10:03.2694732Z ";
const RED = { conclusion: "failure", run_attempt: 1 };
const FOUND = { name: "blast-scour", log: `${T}blast-scour: BLOCKED, 6 problem(s). Mark each item\n${T}##[error]Process completed with exit code 1.\n` };
const LABEL = { name: "live-ok", log: `${T}##[error]live-ok: PR is labelled visual and has no live-ok-tony label.\n` };
const MAP = { name: "blast-scour", log: `${T}codemap-gate: RED: 4 code file(s)\n` };
const ALL = { name: "all", log: `${T}blast-scour=failure\n` };
const STOP = { name: "blast-scour", log: `${T}##[error]blast-scour STOPPED (see the scour step). A rerun or a box-seat scour spends the same plan, so do neither\n` };
const DOWN = { name: "blast-scour", log: `${FOUND.log}${T}##[error]scour unavailable (see the scour step; fallback = manual box-seat r1/r2/r3 DeepSeek scour, then Tony's scour-ok-tony tag)\n` };
const DIED = { name: "webkit", log: `${T}npm ERR! network\n` };
const again = (...jobs) => shouldRetry(RED, jobs.map(j => j.log).join("\n"), machineFailures(jobs).length);

test("retry: review findings, a codemap red and a missing label are verdicts: no rerun", () => {
  for (const jobs of [[FOUND, ALL], [STOP, ALL], [LABEL, ALL], [MAP, ALL], [FOUND, LABEL, ALL], [FOUND, { name: "review-red-comment", log: "" }, ALL]]) assert.equal(again(...jobs), false, jobs.map(j => j.name).join("+"));
});
test("retry: a machine failure still reruns, also next to a verdict", () => {
  for (const jobs of [[DOWN, ALL], [DIED, ALL], [FOUND, DIED, ALL], [ALL], [{ name: "blast-scour", log: "" }, ALL]]) assert.equal(again(...jobs), true, jobs.map(j => j.name).join("+"));
});
test("retry: the echoed step source is not a verdict", () => {
  assert.equal(isVerdict(`${T}\u001b[36;1mrun: echo "blast-scour: BLOCKED, 1 problem"\u001b[0m\n`), false);
});

test("AC5 retry: raw blast-scour: STOPPED line is a verdict; scour unavailable stays a machine failure", () => {
  const rawStop = { name: "blast-scour", log: `${T}blast-scour: STOPPED, diff needs 31 pieces, over the 30-piece limit (SCOUR_MAX_CHUNKS). Do not review it elsewhere: the box seats spend the same plan\n` }, rawDown = { name: "blast-scour", log: `${T}blast-scour: scour unavailable: fallback = manual box-seat\n` };
  assert.deepEqual([isVerdict(rawStop.log), machineFailures([rawStop, ALL]).length, again(rawStop, ALL), isVerdict(rawDown.log), machineFailures([rawDown, ALL]).length, again(rawDown, ALL)], [true, 0, false, false, 1, true]);
});

test("retry: raw blast-scour: scour unavailable is unfinished; ::error::blast-scour: STOPPED is final", () => {
  const rawDown = `${T}blast-scour: scour unavailable: fallback = manual\n`, rawStop = `${T}blast-scour: STOPPED, diff needs 31 pieces\n`, low = `${T}::error::blast-scour: STOPPED, x\n`, downJob = { name: "blast-scour", log: rawDown }, stopJob = { name: "blast-scour", log: rawStop + rawDown }, lowJob = { name: "blast-scour", log: low };
  assert.deepEqual([isVerdict(rawDown), isVerdict(rawStop + rawDown), isVerdict(rawStop), isVerdict(low), isVerdict(low + rawDown)], [false, false, true, true, false]);
  assert.deepEqual([machineFailures([downJob, ALL]).length, again(stopJob, ALL), again(lowJob, ALL)], [1, true, false]);
});
test("retry: rest-states undeclared red (timestamped or raw) is a verdict; exit 2 could-not-run is a machine failure", () => {
  const red = "RED: this PR changes screens its text does not declare. Look at the before/after pictures. If a change is meant, add to the PR text:";
  const undeclared = { name: "rest-states", log: `${T}rest-states: 24 compared, 2 changed, 2 undeclared, 0 broken, 30 s\n${T}${red}\n${T}- q-choice@390: <why>\n` };
  const broken = { name: "rest-states", log: `${T}GATE BROKEN q-choice@390: base: timeout | head: timeout\n${T}rest-states: 24 compared, 0 changed, 0 undeclared, 1 broken, 30 s\n` };
  assert.deepEqual([isVerdict(undeclared.log), isVerdict(`${red}\n`), isVerdict(broken.log), machineFailures([undeclared, ALL]).length, again(undeclared, ALL), machineFailures([broken, ALL]).length, again(broken, ALL)], [true, true, false, 0, false, 1, true]);
});

test("AC6 ci-all-verdict blast-scour failure gives the STOPPED no-rerun/no-box-seat advice", () => {
  const sh = fs.readFileSync(new URL("../tools/operations/ci-all-verdict.sh", import.meta.url), "utf8");
  assert.match(sh, /STOPPED: A rerun or a box-seat scour spends the same plan, so do neither/);
});
