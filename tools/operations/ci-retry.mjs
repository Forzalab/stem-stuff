#!/usr/bin/env node
/* The retry-once + attempt-colour logic (ticket 09, PR 4 / R4): pure, no git, no network.
   SOURCE of the colours: tools/operations/batch.sh:184-186 (green = success on attempt 1; yellow = success on a
   later attempt; red = anything else). SOURCE of the retry rule: SPEC-PR3.md §4 (retry failure /
   timed_out exactly once: attempt 1 only, never cancelled).
   tools/operations/ci-gate.mjs imports attemptColor so the ship gate refuses a yellow (a rerun pass). */

import { parseFailedSpecs } from "./ci-gate.mjs";   // same FAIL-line regex as ship.yml (an import cycle is fine: only called at run time)

// The runs list API calls the attempt `run_attempt` (ship.yml:71); `gh run list --json attempt`
// (tools/operations/batch.sh:177) calls it `attempt`. Both mean the same thing; a missing field is attempt 1.
export function attemptOf(run) {
  const r = run || {};
  const raw = r.run_attempt ?? r.attempt ?? 1;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

// success on attempt 1 = green; success on a later attempt = yellow; everything else = red.
export function attemptColor(run) {
  const r = run || {};
  if (r.conclusion !== "success") return "red";
  return attemptOf(r) === 1 ? "green" : "yellow";
}

// A failed run retries exactly once: failure / timed_out on attempt 1 only. Never cancelled.
// W4: test failures are retried in-job (run-all.sh run()), so this reruns INFRA failures only: when the failed jobs' log
// (failedLog) holds a `FAIL <spec>` line it was a test failure -> false. No FAIL line (runner died, npm ci, browser install) -> true.
// failedLog omitted = unknown, old behaviour.
// failedJobs (optional): how many jobs of the run failed. 0 = the run never started a job (workflow-file error, startup_failure):
// GitHub answers rerun-failed-jobs with HTTP 403 "cannot be retried" -> false. Omitted = unknown, old behaviour.
export function shouldRetry(run, failedLog, failedJobs) {
  const r = run || {};
  if (r.conclusion !== "failure" && r.conclusion !== "timed_out") return false;
  if (failedJobs != null && !(Number(failedJobs) >= 1)) return false;
  if (failedLog != null && parseFailedSpecs(failedLog).length) return false;
  return attemptOf(r) === 1;
}

// A gate job that finished its work and said no: blast-scour findings, a codemap-gate red, a missing or wrong PR label (live-ok), an
// undeclared rest-states screen change (rest-state-diff.mjs prints "RED: this PR changes screens its text does not declare"; its exit 2
// = the gate could not run stays a machine failure and is retried). A rerun gives the same answer. Matched at the start of a log LINE
// (after the runner's timestamp), so the echoed step source never counts.
// "scour unavailable" = the reviewer did not finish = a machine failure, also when older findings are listed next to it.
const VERDICT = /^(?:\S+Z )?(?:blast-scour: (?:BLOCKED, \d+ problem|STOPPED, )|codemap-gate: RED: |RED: this PR changes screens its text does not declare|(?:##\[error\]|::error::)(?:live-ok: |blast-scour:? STOPPED))/m;
const UNFINISHED = /^(?:\S+Z )?(?:(?:##\[error\]|::error::)(?:blast-scour: )?scour unavailable|blast-scour: scour unavailable)/m;
export function isVerdict(log) {
  const t = String(log || "");
  return VERDICT.test(t) && !UNFINISHED.test(t);
}

// The failed jobs a rerun could help: [{ name, log }] minus the verdict jobs. `all` only sums up the others, so it counts only when no other job failed. The job that comments on a red review never counts: a rerun would pay for the review again.
export function machineFailures(jobs) {
  const others = (jobs || []).filter(j => j.name !== "all" && j.name !== "review-red-comment");
  return others.length ? others.filter(j => !isVerdict(j.log)) : (jobs || []);
}
