#!/usr/bin/env node
// CI check `nblo` (No Bugs Left Orphaned), run by .github/workflows/nblo.yml.
//   NBLO-1: the PR has not exactly one type label (bug feat chore refactor test docs).
//   NBLO-2: label bug, and the "First found on commit" or "Fixes:" line is missing, wrong, or not real history.
// The label is the truth: the title, a "Type:" line and visual/nonvisual change nothing. Drafts and dependabot[bot] pass.
// Env: REPO (owner/name), PR (number), GH_TOKEN. Text, labels, base and head are read live from the API (GET only).
// The workflow runs the BASE commit's copy from a temp folder, so this file imports nothing from the repo.
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const TYPES = ["bug", "feat", "chore", "refactor", "test", "docs"];
const FOUND_RE = /^First found on commit ([0-9a-f]{7,40})\b/im;
const FIXES_RE = /^Fixes: ([0-9a-f]{7,40}|unknown)\b/im;
const WAIVE_RE = /#\s*waive\s+NBLO-2\s+"([^"\n]*)"/gi;
const SELF = "from tools/operations/ci-nblo.mjs";

// FOUND and FIXES are read outside HTML comments (first match wins); the waive is read from the raw text.
export function parse(body) {
  const raw = String(body ?? "").replace(/\r\n?/g, "\n");
  const shown = raw.replace(/<!--[\s\S]*?-->/g, "");
  return {
    found: FOUND_RE.exec(shown)?.[1].toLowerCase() ?? null,
    fixes: FIXES_RE.exec(shown)?.[1].toLowerCase() ?? null,
    foundLine: /^First found on commit.*$/im.exec(shown)?.[0] ?? null,
    fixesLine: /^Fixes:.*$/im.exec(shown)?.[0] ?? null,
    waived: [...raw.matchAll(WAIVE_RE)].some((m) => m[1].split(/\s+/).filter(Boolean).length >= 6),
  };
}

export const exempt = ({ author, draft }) => author === "dependabot[bot]" || draft === true;

const clean = (s) => String(s).replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 60);

function errorText(code, wrong) {
  return [
    `${code}, ${SELF}`,
    "Why: a bug without an origin comes back; with the commit we find the cause and what else it broke.",
    `Wrong here: ${wrong}`,
    code === "NBLO-1"
      ? "Next: gh pr edit <pr> --add-label <type> (keep one); then scripts/nblo-stamp --type <type> (a bug: add --found-on <sha> --fixes <sha>)"
      : "Next: scripts/nblo-stamp --type bug --found-on <sha> --fixes <sha>   (paste its block in the PR text)",
    'More flags: --blame <file>:<line> (proposes Fixes, check it) --where live|branch|ci --bug <row> --flags "A=on" --waive "<reason>"',
    "Find the commit: git log -S'<broken text>' -- <file>   or   git blame <file>",
    "Else: git bisect start <bad> <good>",
    `Waive, only for "Fixes: unknown" (6 or more words): # waive NBLO-2 "<reason>"`,
    "False positive? Tell Tony. Definitions: brain _files/ref/nblo.md",
  ].join("\n");
}

// foundExists: true | false | "error". fixes: "ancestor" | "not-ancestor" | "missing" | "error" (the FIXES commit).
export function verdict({ labels = [], body = "", author = "", draft = false, foundExists, fixes }) {
  if (exempt({ author, draft })) return { ok: true, code: null, message: `nblo: ${draft === true ? "draft" : "dependabot"} PR, exempt` };
  const types = labels.filter((l) => TYPES.includes(l));
  if (types.length !== 1) {
    const wrong = `${types.length} type labels (${types.join(", ") || "none"}); set exactly one of ${TYPES.join(" ")}.`;
    return { ok: false, code: "NBLO-1", message: errorText("NBLO-1", wrong) };
  }
  if (types[0] !== "bug") return { ok: true, code: null, message: `nblo: ok, type ${types[0]}` };
  const p = parse(body);
  const wrong = [];
  if (!p.found) {
    wrong.push(p.foundLine ? `the line "${clean(p.foundLine)}" has no commit of 7 to 40 hex characters.` : 'the line "First found on commit <sha>" is missing.');
  } else if (foundExists === false) {
    wrong.push(`found-on commit ${p.found} does not exist here; name a commit of a PR or of main.`);
  } else if (foundExists !== true) {
    wrong.push(`could not check, run the job again (found-on commit ${p.found}).`);
  }
  if (!p.fixes) {
    wrong.push(p.fixesLine ? `the line "${clean(p.fixesLine)}" has no commit and is not "unknown".` : 'the line "Fixes: <sha>" is missing.');
  } else if (p.fixes === "unknown") {
    if (!p.waived) wrong.push('"Fixes: unknown" has no waive with a reason of 6 or more words.');
  } else if (fixes === "missing") {
    wrong.push(`Fixes commit ${p.fixes} does not exist here.`);
  } else if (fixes === "not-ancestor") {
    wrong.push(`Fixes commit ${p.fixes} is not an ancestor of the PR base or head, so it did not bring the bug in here.`);
  } else if (fixes !== "ancestor") {
    wrong.push(`could not check, run the job again (Fixes commit ${p.fixes}).`);
  }
  if (wrong.length) return { ok: false, code: "NBLO-2", message: errorText("NBLO-2", wrong.join(" ")) };
  return { ok: true, code: null, message: `nblo: ok, bug first found on ${p.found}, fixes ${p.fixes}` };
}

function ghGet(path) {
  try {
    return { status: 200, data: JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 })) };
  } catch (e) {
    return { status: Number(/HTTP (\d{3})/.exec(String(e.stderr))?.[1] ?? 0), data: null };
  }
}

// 404 / 422 on a commit = it is not there; anything else that is not 200 = we do not know.
function lookup(get, repo, sha) {
  const r = get(`repos/${repo}/commits/${sha}`);
  if (r.status === 200) return { state: "found", sha: r.data.sha };
  return { state: r.status === 404 || r.status === 422 ? "missing" : "error" };
}

// Same meaning as `git merge-base --is-ancestor`, asked of the compare API (a shallow clone would lie).
function ancestry(get, repo, sha, tips) {
  let unsure = false;
  for (const tip of tips) {
    const r = get(`repos/${repo}/compare/${sha}...${tip}?per_page=1`);
    if (r.status === 200 && (r.data.status === "ahead" || r.data.status === "identical")) return "ancestor";
    if (r.status !== 200 && r.status !== 404) unsure = true;   // 404 here = no common history
  }
  return unsure ? "error" : "not-ancestor";
}

export function run({ env = process.env, get = ghGet, log = console.log } = {}) {
  const fail = (text) => log(env.GITHUB_ACTIONS ? `::error::${text}` : text);
  const repo = env.REPO, n = env.PR;
  const r = get(`repos/${repo}/pulls/${n}`);
  if (r.status !== 200) {
    fail(`NBLO, ${SELF}\nWrong here: could not check, run the job again (reading PR ${clean(n)} gave HTTP ${r.status}).\nNext: gh run rerun <run-id> --failed\nFalse positive? Tell Tony.`);
    return 1;
  }
  const pr = r.data;
  const input = { labels: pr.labels.map((l) => l.name), body: pr.body ?? "", author: pr.user.login, draft: pr.draft };
  const p = parse(input.body);
  log(`nblo: labels=[${clean(input.labels.join(","))}] draft=${input.draft} fixes=${p.fixes ?? "none"}`);
  const types = input.labels.filter((l) => TYPES.includes(l));
  if (!exempt(input) && types.length === 1 && types[0] === "bug") {
    if (p.found) {
      const c = lookup(get, repo, p.found);
      input.foundExists = c.state === "error" ? "error" : c.state === "found";
    }
    if (p.fixes && p.fixes !== "unknown") {
      const c = lookup(get, repo, p.fixes);
      input.fixes = c.state === "found" ? ancestry(get, repo, c.sha, [pr.base.sha, pr.head.sha]) : c.state;
    }
  }
  const v = verdict(input);
  if (v.ok) log(v.message); else fail(v.message);
  return v.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) process.exitCode = run();
