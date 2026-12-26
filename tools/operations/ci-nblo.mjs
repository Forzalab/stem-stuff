#!/usr/bin/env node
// CI check `nblo` (No Bugs Left Orphaned), run by .github/workflows/nblo.yml.
//   NBLO-1: the PR has not exactly one type label (bug feat chore refactor test docs).
//   No type label yet: the "Type: <word>" line of the PR text sets it (that word only, from the list; drafts and dependabot not).
//   NBLO-2: label bug, and the "First found on commit" or "Fixes:" line is missing, wrong, or not real history.
// The label is the truth: a set type label is never changed; the title and visual/nonvisual change nothing. Drafts and dependabot[bot] pass.
// Env: REPO (owner/name), PR (number), GH_TOKEN. Text, labels, base and head are read live from the API.
// One write: the type label. A label set with the workflow token starts no new run, so it costs 0 CI runs.
// The workflow runs the BASE commit's copy from a temp folder, so this file imports nothing from the repo.
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const TYPES = ["bug", "feat", "chore", "refactor", "test", "docs"];
// The commit may stand in single backticks, as GitHub users write it.
const FOUND_RE = /^First found on commit (?:`([0-9a-f]{7,40})`|([0-9a-f]{7,40})\b)/im;
const FIXES_RE = /^Fixes: (?:`([0-9a-f]{7,40}|unknown)`|([0-9a-f]{7,40}|unknown)\b)/im;
const WAIVE_RE = /#\s*waive\s+NBLO-2\s+"([^"\n]*)"/gi;
// An empty "Type:" line (the template has one) does not count.
const TYPE_RE = /^Type:[ \t]*`?([A-Za-z]+)`?[ \t]*$/gim;
const SELF = "from tools/operations/ci-nblo.mjs";

// FOUND and FIXES are read outside HTML comments (first match wins). The waive (the hook uses the same rule): read from the
// raw text, any case, reason in plain double quotes, 6 or more words, and a reason with "<reason" in it never counts.
const counts = (reason) => !/<reason/i.test(reason) && reason.split(/\s+/).filter(Boolean).length >= 6;
const value = (re, text) => { const m = re.exec(text); return (m?.[1] ?? m?.[2])?.toLowerCase() ?? null; };
export function parse(body) {
  const raw = String(body ?? "").replace(/\r\n?/g, "\n");
  const shown = raw.replace(/<!--[\s\S]*?-->/g, "");
  const words = new Set([...shown.matchAll(TYPE_RE)].map((m) => m[1].toLowerCase()));
  return {
    type: words.size === 1 ? TYPES.find((t) => words.has(t)) ?? null : null,
    found: value(FOUND_RE, shown),
    fixes: value(FIXES_RE, shown),
    foundLine: /^First found on commit.*$/im.exec(shown)?.[0] ?? null,
    fixesLine: /^Fixes:.*$/im.exec(shown)?.[0] ?? null,
    waived: [...raw.matchAll(WAIVE_RE)].some((m) => counts(m[1])),
  };
}

export const exempt = ({ author, draft }) => author === "dependabot[bot]" || draft === true;

const clean = (s) => String(s).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/##\[/g, "## [").slice(0, 60);
// A workflow command is one line: encoded, the annotation shows the whole text.
const annotation = (text) => `::error::${text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A")}`;
const rerun = (repo, runId) => `gh api -X POST repos/${repo}/actions/runs/${runId}/rerun-failed-jobs`;

// `gh pr ...` is refused in cloud sessions, so every command here is `gh api`. nblo-stamp lives in the brain repo.
function errorText(code, wrong, { repo, pr, runId, types = [], unsure = false }) {
  const next = code === "NBLO-2"
    ? ["Next: make the block with  brain repo: scripts/nblo-stamp --type bug --found-on <sha> --fixes <sha>",
      `Then put it in the WHOLE PR text, saved in <file>:  gh api -X PATCH repos/${repo}/pulls/${pr} -F body=@<file>`]
    : [types.length > 1
      ? `Next: gh api -X DELETE repos/${repo}/issues/${pr}/labels/<type>   (until one type label is left)`
      : "Next: write `Type: <word>` in the PR text (the check sets the label)",
      ...(types.length ? [] : [`Or by hand: gh api repos/${repo}/issues/${pr}/labels -f 'labels[]=<type>'`]),
      "Text block: brain repo: scripts/nblo-stamp --type <type>   (a bug: add --found-on <sha> --fixes <sha>)"];
  return [
    `${code}, ${SELF}`,
    "Why: a bug without an origin comes back; with the commit we find the cause and what else it broke.",
    `Wrong here: ${wrong}`,
    ...(unsure ? [`Could not check? ${rerun(repo, runId)}`] : []),
    ...next,
    'More flags: --blame <file>:<line> (proposes Fixes, check it) --where live|branch|ci --bug <row> --flags "A=on" --waive "<reason>"',
    "Find the commit: git log -S'<broken text>' -- <file>   or   git blame <file>",
    "Else: git bisect start <bad> <good>",
    `Waive, only for "Fixes: unknown" (6 or more words): # waive NBLO-2 "<reason>"`,
    "False positive? Tell Tony. Definitions: brain _files/ref/nblo.md",
  ].join("\n");
}

// foundExists: true | false | "error". fixes: "ancestor" | "not-ancestor" | "missing" | "error" (the FIXES commit).
export function verdict({ labels = [], body = "", author = "", draft = false, foundExists, fixes, repo = "<owner>/<repo>", pr = "<n>", runId = "<run id>" }) {
  if (exempt({ author, draft })) return { ok: true, code: null, message: `nblo: ${draft === true ? "draft" : "dependabot"} PR, exempt` };
  const types = labels.filter((l) => TYPES.includes(l));
  if (types.length !== 1) {
    const wrong = `${types.length} type labels (${types.join(", ") || "none"}); set exactly one of ${TYPES.join(" ")}.`;
    return { ok: false, code: "NBLO-1", message: errorText("NBLO-1", wrong, { repo, pr, runId, types }) };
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
  if (wrong.length) return { ok: false, code: "NBLO-2", message: errorText("NBLO-2", wrong.join(" "), { repo, pr, runId, unsure: wrong.some((w) => w.startsWith("could not check")) }) };
  return { ok: true, code: null, message: `nblo: ok, bug first found on ${p.found}, fixes ${p.fixes}` };
}

function gh(args) {
  try {
    return { status: 200, data: JSON.parse(execFileSync("gh", ["api", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 })) };
  } catch (e) {
    return { status: Number(/HTTP (\d{3})/.exec(String(e.stderr))?.[1] ?? 0), data: null };
  }
}
const ghGet = (path) => gh([path]);
const ghAddLabel = (path, label) => gh([path, "-f", `labels[]=${label}`]);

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

export function run({ env = process.env, get = ghGet, post = ghAddLabel, log = console.log } = {}) {
  const fail = (text) => log(env.GITHUB_ACTIONS ? annotation(text) : text);
  const repo = env.REPO, n = env.PR, runId = env.GITHUB_RUN_ID || "<run id>";
  const r = get(`repos/${repo}/pulls/${n}`);
  if (r.status !== 200) {
    fail(`NBLO, ${SELF}\nWrong here: could not check, run the job again (reading PR ${clean(n)} gave HTTP ${r.status}).\nNext: ${rerun(repo, runId)}\nFalse positive? Tell Tony.`);
    return 1;
  }
  const pr = r.data;
  const input = { labels: pr.labels.map((l) => l.name), body: pr.body ?? "", author: pr.user.login, draft: pr.draft, repo, pr: n, runId };
  const p = parse(input.body);
  // Before the commit lookups, so a `bug` label set here still goes through NBLO-2.
  if (!exempt(input) && p.type && !input.labels.some((l) => TYPES.includes(l))) {
    const s = post(`repos/${repo}/issues/${n}/labels`, p.type);
    if (s.status === 200) input.labels.push(p.type);
    log(s.status === 200 ? `nblo: set label ${p.type}` : `nblo: could not set label ${p.type} (HTTP ${s.status})`);
  }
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
