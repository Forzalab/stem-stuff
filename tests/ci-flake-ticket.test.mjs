// The PR comments of tools/operations/ci-flake-ticket.mjs, run through the CLI against a fake `gh` that keeps the comments in a file.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), "../tools/operations/ci-flake-ticket.mjs");
const FAKE_GH = `#!/usr/bin/env node
const fs = require("fs"), a = process.argv.slice(2), db = process.env.FAKE_DB, list = JSON.parse(fs.readFileSync(db, "utf8")), m = a[a.indexOf("--method") + 1];
if (!a.some((s) => /^repos\\/o\\/r\\/issues\\/(7\\/comments(\\?.*)?|comments\\/\\d+)$/.test(s))) { console.error("wrong address " + a); process.exit(1); }
if (!a.includes("--method")) { console.log(JSON.stringify([list])); process.exit(0); }
const body = JSON.parse(fs.readFileSync(0, "utf8")).body;
if (m === "POST") list.push({ id: list.length + 1, body, calls: ["POST"] });
else { const c = list.find((x) => a.some((s) => s.endsWith("/comments/" + x.id))); c.body = body; c.calls.push(m); }
fs.writeFileSync(db, JSON.stringify(list));
`;

function fakeRepo(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "flake-gh-")), db = path.join(d, "db.json");
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  fs.writeFileSync(path.join(d, "gh"), FAKE_GH, { mode: 0o755 });
  fs.writeFileSync(db, "[]");
  const env = { ...process.env, PATH: `${d}${path.delimiter}${process.env.PATH}`, FAKE_DB: db, GITHUB_REPOSITORY: "o/r", PR_NUMBER: "7", FLAKE_MD: path.join(d, "t.md") };
  const cli = (...args) => { const r = spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", env }); assert.equal(r.status, 0, r.stderr); };
  return { cli, comments: () => JSON.parse(fs.readFileSync(db, "utf8")) };
}

test("flake fallback: the first flake posts one comment, the next one edits it", (t) => {
  const { cli, comments } = fakeRepo(t);
  cli("--fallback", "flow", "u1", "2026-12-25");
  cli("--fallback", "bar", "u2", "2026-12-25");
  assert.deepEqual(comments().map((c) => c.calls), [["POST", "PATCH"]]);
  assert.match(comments()[0].body, /- \[ \] flow — u1 .*\n- \[ \] bar — u2 /);
});

test("red review: one comment per head, edited on the same head; each cause has its own text and next step", (t) => {
  const { cli, comments } = fakeRepo(t), a = "a".repeat(40), b = "b".repeat(40);
  cli("--review-red", "stopped", a, "https://x/runs/1");
  cli("--review-red", "open", a, "https://x/runs/2");
  cli("--review-red", "open", b, "https://x/runs/3");
  assert.deepEqual(comments().map((c) => c.calls), [["POST", "PATCH"], ["POST"]]);
  assert.ok(comments()[0].body.includes(a) && comments()[0].body.includes("https://x/runs/2"));
  const text = {};
  for (const why of ["stopped", "open", "unfinished", "codemap", "other-red"]) {
    const sha = why.padEnd(40, "0");
    cli("--review-red", why, sha, "u");
    text[why] = comments().at(-1).body.replaceAll(sha, "");
  }
  assert.equal(new Set(Object.values(text)).size, 5);
  for (const why of ["stopped", "open", "unfinished"]) assert.match(text[why], /native subagents.*blast-scour-manual-review\.md/s);
  for (const why of ["codemap", "other-red"]) assert.doesNotMatch(text[why], /native subagents/);
  assert.match(text.open, /reproduce each finding, then mark it in \.blast\/pr-7\.jsonl/);
  assert.doesNotMatch(Object.values(text).join(""), /rerun/);   // nobody can promise one here
  cli("--review-red", "", "c".repeat(40), "u");
  assert.match(comments().at(-1).body, /did not finish, see the run/);
});
