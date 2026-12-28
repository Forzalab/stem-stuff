// Smoke / sanity for the NBLO check (tools/operations/ci-nblo.mjs, .github/workflows/nblo.yml): fake API, no network.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { TYPES, parse, verdict, run } from "../tools/operations/ci-nblo.mjs";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const FOUND = "First found on commit 1a2b3c4d5e6f (live).", FIXES = "Fixes: 0f1e2d3c4b5a";
const BODY = `## NBLO\n\nType: bug\n${FOUND}\n${FIXES}\n`;
const bug = (o = {}) => verdict({ labels: ["bug", "nonvisual"], body: BODY, author: "dev", draft: false, foundExists: true, fixes: "ancestor", ...o });
const waive = (words) => `Fixes: unknown\n# waive NBLO-2 "${"word ".repeat(words).trim()}"\n`;

// code + origin, why, what is wrong, command with every flag, how to find, waive, false positive; 12 lines or fewer
function whole(message, code) {
  const lines = message.split("\n");
  assert.ok(lines.length <= 12, `${lines.length} lines`);
  assert.equal(lines[0], `${code}, from tools/operations/ci-nblo.mjs`);
  assert.match(lines[1], /^Why: a bug without an origin comes back/);
  assert.match(lines[2], /^Wrong here: /);
  for (const part of ["brain repo: scripts/nblo-stamp", "--type", "--found-on", "--fixes", "--blame", "--where", "--bug", "--flags", "--waive",
    "git log -S'<broken text>' -- <file>", "git blame <file>", "git bisect start <bad> <good>", '# waive NBLO-2 "<reason>"', "False positive? Tell Tony.", "_files/ref/nblo.md"]) {
    assert.ok(message.includes(part), `missing ${part}`);
  }
  assert.equal(parse(message).waived, false, "an error text pasted into a PR must not open the gate");
}

test("NBLO-1: 0 or 2 type labels are red, exactly 1 is green", () => {
  for (const labels of [[], ["visual", "enhancement", "documentation"], ["feat", "bug"]]) {
    const v = verdict({ labels });
    assert.equal(v.code, "NBLO-1");
    whole(v.message, "NBLO-1");
  }
  for (const t of TYPES.filter((x) => x !== "bug")) assert.equal(verdict({ labels: [t, "visual"], body: "Type: bug" }).ok, true, t);
});

test("NBLO-2: each broken bug text is red with its own sentence", () => {
  const cases = [
    [{ body: FIXES }, /First found on commit <sha>" is missing/],
    [{ body: FOUND }, /"Fixes: <sha>" is missing/],
    [{ body: `First found on commit HEAD\n${FIXES}` }, /has no commit of 7 to 40/],
    [{ body: `${FOUND}\nFixes: #12` }, /has no commit and is not "unknown"/],
    [{ foundExists: false }, /found-on commit 1a2b3c4d5e6f does not exist here; name a commit of a PR or of main/],
    [{ fixes: "missing" }, /Fixes commit 0f1e2d3c4b5a does not exist/],
    [{ fixes: "not-ancestor" }, /is not an ancestor/],
    [{ fixes: "error" }, /could not check, run the job again/],
    [{ foundExists: "error" }, /could not check, run the job again/],
  ];
  for (const [over, sentence] of cases) {
    const v = bug(over);
    assert.equal(v.code, "NBLO-2", String(sentence));
    assert.match(v.message, sentence);
    whole(v.message, "NBLO-2");
  }
  assert.equal(bug().ok, true);
});

test("unknown: needs a waive of 6 words, in the raw text", () => {
  const go = (body) => bug({ body: `${FOUND}\n${body}` }).ok;
  assert.equal(go("Fixes: unknown"), false);
  assert.equal(go(waive(5)), false);
  assert.equal(go(waive(6)), true);
  assert.equal(go(`Fixes: unknown\n<!-- ${waive(6).split("\n")[1]} -->`), true);
});

test("commands are gh api with the real repo and PR number; a run id for could-not-check", () => {
  const at = { repo: "o/r", pr: "7", runId: "99" };
  assert.match(verdict({ ...at, labels: [] }).message, /^Or by hand: gh api repos\/o\/r\/issues\/7\/labels -f 'labels\[\]=<type>'$/m);
  assert.match(verdict({ ...at, labels: ["bug", "feat"] }).message, /^Next: gh api -X DELETE repos\/o\/r\/issues\/7\/labels\/<type>/m);
  assert.match(bug({ ...at, body: "" }).message, /gh api -X PATCH repos\/o\/r\/pulls\/7 -F body=@<file>/);
  const unsure = bug({ ...at, fixes: "error" }).message;
  assert.match(unsure, /gh api -X POST repos\/o\/r\/actions\/runs\/99\/rerun-failed-jobs/);
  whole(unsure, "NBLO-2");
  for (const m of [verdict({ labels: [] }).message, bug({ body: "" }).message]) assert.doesNotMatch(m, /gh pr /);
});

test("the sha may stand in single backticks", () => {
  const p = parse("First found on commit `1a2b3c4d5e6f`.\nFixes: `0f1e2d3c4b5a`");
  assert.deepEqual([p.found, p.fixes], ["1a2b3c4d5e6f", "0f1e2d3c4b5a"]);
  assert.equal(parse("Fixes: `unknown`").fixes, "unknown");
  assert.equal(parse("Fixes: `0f1e2d3").fixes, null);
});

test("waive: any case, plain double quotes, and a placeholder reason never counts", () => {
  const w = (line) => parse(line).waived;
  assert.equal(w('# WAIVE nblo-2 "one two three four five six"'), true);
  assert.equal(w("# waive NBLO-2 'one two three four five six'"), false);
  assert.equal(w('# waive NBLO-2 "<reason, 6 or more words go here>"'), false);
  assert.equal(w('# waive NBLO-2 "put your <Reason> here one two three four"'), false);
});

test("in Actions the annotation is one line with the whole text; PR text starts no second command", () => {
  const out = [];
  const body = "First found on commit %0A::warning::x ##[error]y\r::stop-commands::z\nFixes: 100%";
  assert.equal(run({ env: { REPO: "o/r", PR: "1", GITHUB_ACTIONS: "true", GITHUB_RUN_ID: "5" }, get: api({ body }), log: (s) => out.push(s) }), 1);
  const [, error] = out;
  assert.ok(error.startsWith("::error::NBLO-2, "));
  assert.doesNotMatch(error, /[\r\n]|##\[/);
  assert.ok(error.includes("%250A::warning::x") && error.includes("%0AFalse positive?"), error);
});

test("comments hide FOUND and FIXES; first shown line wins; CRLF and upper case are read", () => {
  assert.equal(bug({ body: `<!--\n${BODY}-->` }).code, "NBLO-2");
  assert.deepEqual([parse(`<!--\nFixes: aaaaaaa\n-->\r\nfixes: BBBBBBB\r\nFixes: ccccccc`).fixes], ["bbbbbbb"]);
});

test("draft and dependabot pass", () => {
  assert.equal(verdict({ labels: [], draft: true }).ok, true);
  assert.equal(verdict({ labels: [], author: "dependabot[bot]" }).ok, true);
});

test("PR template: the example matches the rules, sits in a comment and opens nothing", () => {
  const tpl = read(".github/pull_request_template.md");
  assert.match(tpl, /^## NBLO$/m);
  assert.match(tpl, /^First found on commit ([0-9a-f]{7,40})\b/m);
  assert.match(tpl, /^Fixes: ([0-9a-f]{7,40}|unknown)\b/m);
  assert.match(tpl, /# waive NBLO-2 "<reason>"/);
  assert.deepEqual([parse(tpl).found, parse(tpl).fixes, parse(tpl).waived], [null, null, false]);
  assert.match(tpl, /- \[ \] Exactly one type label/);
  assert.match(tpl, /^## NBLO\n\nType: \n\n<!--/m);
});

const api = (pr, over = {}) => (path) => {
  for (const [k, v] of Object.entries(over)) if (path.includes(k)) return v;
  if (path.includes("/pulls/")) return { status: 200, data: { labels: [{ name: "bug" }], body: BODY, user: { login: "dev" }, draft: false, base: { sha: "base0" }, head: { sha: "head0" }, ...pr } };
  if (path.includes("/commits/")) return { status: 200, data: { sha: "f".repeat(40) } };
  return { status: 200, data: { status: path.includes("...head0") ? "ahead" : "diverged" } };
};
function go(pr, over) {
  const out = [];
  const code = run({ env: { REPO: "o/r", PR: "1" }, get: api(pr, over), log: (s) => out.push(s) });
  return { code, out: out.join("\n") };
}

test("run: live API answers become the verdict, and the read values are printed also when green", () => {
  const ok = go({});
  assert.equal(ok.code, 0);
  assert.match(ok.out, /^nblo: labels=\[bug\] draft=false fixes=0f1e2d3c4b5a$/m);
  for (const status of [404, 422]) assert.match(go({}, { "/commits/": { status } }).out, /does not exist/);
  for (const status of [0, 403, 500]) {
    for (const where of ["/commits/", "/compare/", "/pulls/"]) {
      const r = go({}, { [where]: { status } });
      assert.equal(r.code, 1);
      assert.match(r.out, /could not check, run the job again/);
      assert.doesNotMatch(r.out, /does not exist|not found|not an ancestor/);
    }
  }
  assert.match(go({}, { "/compare/": { status: 404 } }).out, /not an ancestor/);
  assert.equal(go({ draft: true, labels: [] }).code, 0);
});

test("workflow: re-runs on a text edit, writes labels only, runs the base copy, no PR text in a run line", () => {
  const y = read(".github/workflows/nblo.yml");
  assert.match(y, /types: \[opened, edited, reopened, synchronize, labeled, unlabeled, ready_for_review, converted_to_draft\]/);
  assert.match(y, /^permissions: \{ contents: read, pull-requests: write \}$/m);
  assert.match(y, /git show "\$BASE_SHA:\$script"/);
  const runs = [...y.matchAll(/^( *)(?:- )?run: \|\n((?:\1 {2}.*\n| *\n)+)/gm)].map((m) => m[2]);   // the shell text only: a later step's env: may hold ${{ }}
  assert.equal(runs.length, 2);
  for (const r of runs) assert.doesNotMatch(r, /\$\{\{/);
  assert.equal(y.match(/^ *(?:- )?run:|script:/gm).length, runs.length);   // no other form of shell or script text
});

// TQ-871302: without `opened` a new PR has no run of its own yet; a hand-started run or a draft on the same commit must not hold the required name `live-ok` for it (skipped = passed).
test("tests.yml: no run on `opened`; only a ready PR reports the required check name live-ok", () => {
  const y = read(".github/workflows/tests.yml"), job = y.slice(y.indexOf("\n  live-ok:"), y.indexOf("\n  blast-scour:"));
  assert.doesNotMatch(y.match(/^    types: \[.*?\]/m)[0], /\bopened\b/);
  const expr = job.match(/^    name: \$\{\{ (.+) \}\}$/m)?.[1];
  assert.ok(expr, "the live-ok job has no name of its own: a skipped one counts as passed");
  const name = (event, draft) => new Function("github", `return ${expr.replaceAll("==", "===")}`)({ event_name: event, event: { pull_request: { draft } } });
  assert.equal(name("pull_request", false), "live-ok");
  for (const [e, d] of [["workflow_dispatch"], ["push"], ["schedule"], ["pull_request", true]]) assert.notEqual(name(e, d), "live-ok", e);
});

test("run: quotes, backticks and $(id) in the PR text stay text; only hex commits reach an API path", () => {
  const nasty = 'First found on commit "; `id` $(id)\nFixes: $(id)\n';
  const paths = [];
  const get = (p) => (paths.push(p), api({ body: nasty })(p));
  const out = [];
  assert.equal(run({ env: { REPO: "o/r", PR: "1" }, get, log: (s) => out.push(s) }), 1);
  assert.deepEqual(paths, ["repos/o/r/pulls/1"]);
  assert.match(out.join("\n"), /\$\(id\)/);
});

// TQ-871302: the check sets the type label from the "Type:" line, so a new PR needs one hand-set label only.
function label(body, pr = {}, status = 200) {
  const out = [], sent = [];
  const post = (path, word) => (sent.push([path, word]), { status });
  const code = run({ env: { REPO: "o/r", PR: "1" }, get: api({ labels: [], body, ...pr }), post, log: (s) => out.push(s) });
  return { code, sent, out: out.join("\n") };
}
const SET = (word) => [["repos/o/r/issues/1/labels", word]];
const nothing = (r) => { assert.deepEqual(r.sent, []); assert.equal(r.code, 1); assert.match(r.out, /^NBLO-1, /m); };

test("type label: the Type line sets it, and the same run counts it", () => {
  const r = label("## NBLO\r\n\r\ntype: `Feat` \r\n");
  assert.deepEqual(r.sent, SET("feat"));
  assert.equal(r.code, 0);
  assert.match(r.out, /nblo: ok, type feat/);
});

test("type label: two different words set nothing", () => {
  for (const body of ["Type: feat\nType: chore", "Type: feat\nType: feature"]) nothing(label(body));
});

test("type label: the same word twice plus the empty template line sets it", () => {
  const r = label("Type: \n\nType: docs\nType: DOCS\n");
  assert.deepEqual(r.sent, SET("docs"));
  assert.equal(r.code, 0);
});

test("type label: an unknown word sets nothing", () => {
  for (const body of ["Type: feature", "Type: $(id)", "Type: feat; id", "Type:\nfeat"]) nothing(label(body));
});

test("type label: a Type line inside a comment sets nothing", () => {
  nothing(label("Type: \n<!--\nType: bug\n-->\n"));
});

test("type label: a type label already there is never changed", () => {
  const r = label("Type: feat", { labels: [{ name: "chore" }] });
  assert.deepEqual(r.sent, []);
  assert.match(r.out, /nblo: ok, type chore/);
});

test("type label: the API refuses = red NBLO-1, Type line named first", () => {
  const r = label("Type: feat", {}, 403);
  assert.deepEqual(r.sent, SET("feat"));
  assert.equal(r.code, 1);
  assert.match(r.out, /could not set label feat \(HTTP 403\)/);
  assert.match(r.out, /^NBLO-1, [\s\S]*^Wrong here: 0 type labels[\s\S]*^Next: write `Type: <word>` in the PR text[\s\S]*gh api repos\/o\/r\/issues\/1\/labels -f /m);
});

test("type label: a set bug label still goes through NBLO-2", () => {
  const r = label(`Type: bug\n${FOUND}\nFixes: #12`);
  assert.deepEqual(r.sent, SET("bug"));
  assert.equal(r.code, 1);
  assert.match(r.out, /^NBLO-2, /m);
});

test("type label: draft and dependabot PRs get nothing set", () => {
  for (const pr of [{ draft: true }, { user: { login: "dependabot[bot]" } }]) {
    const r = label("Type: feat", pr);
    assert.deepEqual(r.sent, []);
    assert.equal(r.code, 0);
  }
});
