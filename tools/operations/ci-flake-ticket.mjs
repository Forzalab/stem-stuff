#!/usr/bin/env node
/* The flake ticket (Tony, Nov 15): an unjailed FLAKY spec on a PR run passes yellow and is filed, not blocked.
   One GitHub issue titled "flake tickets" (label `flake`); one checklist line per flake:
     - [ ] <spec> — <run url> — <date>
   A spec that already has an UNCHECKED line is not added again. Pure part = appendTickets; the CLI is the gh glue (issues: write
   in the one job that runs it, tests.yml `flake-ticket`).
     node tools/operations/ci-flake-ticket.mjs <spec,spec> <run url> [date]      (env GH_TOKEN, GITHUB_REPOSITORY) */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const TICKET_TITLE = "flake tickets", TICKET_LABEL = "flake";
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const ticketLine = (spec, url, date) => `- [ ] ${spec} — ${url} — ${date}`;
export const hasOpenLine = (body, spec) => new RegExp(`^- \\[ \\] ${esc(spec)} — `, "m").test(String(body || ""));

// -> { body, added: [specs written], skipped: [specs already open] }
export function appendTickets(body, specs, url, date) {
  let b = String(body || "").replace(/\s+$/, ""), added = [], skipped = [];
  for (const spec of [...new Set(specs)].filter(Boolean)) {
    if (hasOpenLine(b, spec)) { skipped.push(spec); continue; }
    b += `${b ? "\n" : ""}${ticketLine(spec, url, date)}`;
    added.push(spec);
  }
  return { body: b + "\n", added, skipped };
}

const gh = (args, input) => execFileSync("gh", args, { encoding: "utf8", input });

/* FLAKE-VISIBILITY (Issues are off on this repo): the fallback sink. The same checklist, kept as ONE comment on the PR whose run
   flaked (marker below; edited in place, deduped like the issue) + flake-tickets.md for the job summary and an artifact.
   Needs only GITHUB_TOKEN with pull-requests: write; no new secret.
     node tools/operations/ci-flake-ticket.mjs --fallback <spec,spec> <run url> [date]   (env GH_TOKEN, GITHUB_REPOSITORY, PR_NUMBER?, FLAKE_MD?) */
export const COMMENT_MARKER = "<!-- flake-tickets -->";
export const COMMENT_HEAD = `${COMMENT_MARKER}\n### flake tickets\nSpecs that failed once and passed on retry in this PR's runs. A spec already listed is not added again.\n`;
export function commentBody(existing, specs, url, date) {
  const base = String(existing || "").includes(COMMENT_MARKER) ? existing : COMMENT_HEAD;
  return appendTickets(base, specs, url, date);
}
// One comment per marker on a PR: edit it or post it. makeBody(old body or "") -> the new body, or null = leave it alone.
function upsertComment(repo, pr, marker, makeBody) {
  const list = JSON.parse(gh(["api", "--paginate", "--slurp", `repos/${repo}/issues/${pr}/comments?per_page=100`])).flat();
  const mine = list.find((c) => String(c.body || "").includes(marker));
  const body = makeBody(mine ? mine.body : "");
  if (body === null) return false;
  if (mine) gh(["api", "--method", "PATCH", `repos/${repo}/issues/comments/${mine.id}`, "--input", "-"], JSON.stringify({ body }));
  else gh(["api", "--method", "POST", `repos/${repo}/issues/${pr}/comments`, "--input", "-"], JSON.stringify({ body }));
  return true;
}

/* REVIEW-RED (Tony, Dec 25): a red blast-scour says why, in one comment per PR and head (tests.yml `review-red-comment`).
     node tools/operations/ci-flake-ticket.mjs --review-red <why> <head sha> <run url>   (env GH_TOKEN, GITHUB_REPOSITORY, PR_NUMBER) */
const PROTOCOL = "by the blast-scour protocol in brain: projects/calc/topics/blast-scour-manual-review.md. A finding counts as real only after a second, fresh agent has reproduced it. This comment does not make the check green: that takes a new review run or Tony's label.";
const MANUAL = `Next step: use native subagents for a manual review, ${PROTOCOL}`;
const REVIEW_WHY = {
  stopped: ["The robot review stopped: it spent its budget or could not start.", MANUAL],
  open: ["The robot review left open findings.", `Next step: use native subagents to reproduce each finding, then mark it in .blast/pr-${process.env.PR_NUMBER}.jsonl, ${PROTOCOL}`],
  unfinished: ["The robot review did not finish, see the run.", MANUAL],
  codemap: ["The code map page is missing in this PR.", "Next step: add or fix the code map row, then push."],
  "other-red": ["Another check on this head is not green.", "Next step: fix that check first, no review on a red head."],
};
export function reviewRed(why, sha, url, env = process.env) {
  const marker = `<!-- review-red ${sha} -->`, [reason, next] = REVIEW_WHY[why] || REVIEW_WHY.unfinished;
  return upsertComment(env.GITHUB_REPOSITORY, env.PR_NUMBER, marker, () => `${marker}\n${reason}\nHead: ${sha}\nRun: ${url}\n\n${next}\n`);
}
export function fallback(specs, url, date, env = process.env) {
  const md = env.FLAKE_MD || "flake-tickets.md";
  const lines = appendTickets("", specs, url, date).body;
  writeFileSync(md, `### flake tickets (Issues off: not filed as an issue)\n${lines}`);
  const pr = env.PR_NUMBER, repo = env.GITHUB_REPOSITORY;
  if (!pr || !repo) return { md, commented: false };
  const commented = upsertComment(repo, pr, COMMENT_MARKER, (old) => { const r = commentBody(old, specs, url, date); return r.added.length ? r.body : null; });
  return { md, commented };
}

export function main(argv, today = new Date().toISOString().slice(0, 10)) {
  if (argv[0] === "--review-red") {
    const [, why, sha, url] = argv;
    if (!sha || !url || !process.env.PR_NUMBER || !process.env.GITHUB_REPOSITORY) { console.error("usage: ci-flake-ticket.mjs --review-red <why> <head sha> <run url>"); return 2; }
    reviewRed(why, sha, url);
    console.log("review comment written");
    return 0;
  }
  if (argv[0] === "--fallback") {
    const [, specsArg, url, date = today] = argv;
    const specs = String(specsArg || "").split(",").map((x) => x.trim()).filter(Boolean);
    if (!specs.length || !url) { console.error("usage: ci-flake-ticket.mjs --fallback <spec,spec> <run url> [date]"); return 2; }
    const r = fallback(specs, url, date);
    console.log(`flake tickets: wrote ${r.md}${r.commented ? ", PR comment updated" : ""}`);
    return 0;
  }
  const [specsArg, url, date = today] = argv;
  const specs = String(specsArg || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!specs.length || !url) { console.error("usage: ci-flake-ticket.mjs <spec,spec> <run url> [date]"); return 2; }
  const repo = process.env.GITHUB_REPOSITORY;
  try { gh(["label", "create", TICKET_LABEL, "--description", "flaky spec ticket", "--color", "fbca04", "-R", repo]); } catch { /* exists */ }
  const found = JSON.parse(gh(["issue", "list", "-R", repo, "--label", TICKET_LABEL, "--state", "open", "--search", `"${TICKET_TITLE}" in:title`, "--json", "number,title,body"]))
    .find((i) => i.title === TICKET_TITLE);
  const r = appendTickets(found ? found.body : "", specs, url, date);
  if (!r.added.length) { console.log(`flake tickets: nothing new (${r.skipped.join(", ")} already open)`); return 0; }
  if (found) gh(["issue", "edit", String(found.number), "-R", repo, "--body-file", "-"], r.body);
  else gh(["issue", "create", "-R", repo, "--title", TICKET_TITLE, "--label", TICKET_LABEL, "--body-file", "-"], r.body);
  console.log(`flake tickets: filed ${r.added.join(", ")}`);
  return 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv.slice(2)));
