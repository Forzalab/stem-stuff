// Smoke / sanity for the why-mark check (tools/operations/ci-why-mark.mjs): a small made-up git repo with a copy of the real place (keyVerdict, #822).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const CHECK = fileURLToPath(new URL("../tools/operations/ci-why-mark.mjs", import.meta.url));
const MARK = "WHY" + "(#822):";                                   // split, so this file is no marked file
const BASE = `function keyVerdict(b, v) {
  clear(b);
  // ${MARK} Next is a navigation key, a finished item has no next edit that opens it again
  if (v === "bad" && !b.classList.contains("nx")) b.disabled = true;
  // WHY-END(#822)
  swap(b);
}
`;
const R = "WHY-OK(#822): the Next key is gone, so nothing needs the exception now";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "why-mark-")), repo = path.join(dir, "repo"), body = path.join(dir, "body.txt");
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_"))), GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: "1" };
const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: repo, env, encoding: "utf8", stdio: "pipe" }).trim();
const file = (f) => path.join(repo, f);
const edit = (f, from, to) => () => { const s = fs.readFileSync(file(f), "utf8"); assert.ok(s.includes(from), `no "${from}" in ${f}`); fs.writeFileSync(file(f), s.replace(from, to)); };
const commit = (m) => { git("add", "-A"); git("commit", "-m", m, "--allow-empty"); return git("rev-parse", "HEAD"); };
fs.mkdirSync(repo); git("init", "-b", "main");
fs.writeFileSync(file("a.js"), BASE); fs.writeFileSync(file("other.js"), "x\n");
const B = commit("base");
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

const rm = () => fs.rmSync(file("a.js"));
const drop = edit("a.js", ' && !b.classList.contains("nx")', "");
const other = () => fs.writeFileSync(file("other.js"), "y\n");
// main moved the block and was merged in: the base is main's new tip
const mainMoved = () => { git("checkout", "-B", "m"); drop(); const tip = commit("main"); other(); return tip; };

// a marked file with a non-ASCII name is in the base, then the exception is dropped
const oddName = () => { fs.renameSync(file("a.js"), file("\u00e9.js")); const tip = commit("odd"); edit("\u00e9.js", ' && !b.classList.contains("nx")', "")(); return tip; };
const nul = () => { drop(); fs.appendFileSync(file("a.js"), "\0\n"); };           // git calls it binary
const noEnd = () => fs.writeFileSync(file("other.js"), `x\n// ${"WHY" + "(#7):"} a new choice\ny();\n`);

// name, wanted exit code, PR text, the change (may give back a new base), wanted output
const CASES = [
  ["another file changes", 0, "", other],
  ["same file, line outside the block", 0, "", edit("a.js", "swap(b);", "swap(b, 1);")],
  ["lines added above: the block moves, stays the same", 0, "", edit("a.js", "function", "// a\n// b\n// c\nfunction")],
  ["only spaces change in the block", 0, "", edit("a.js", "  if (v", "      if (v")],
  ["the #808 case: the exception is dropped", 1, "", drop],
  ["a line is put inside the block", 1, "", edit("a.js", "  // WHY-END", "  b.disabled = true;\n  // WHY-END")],
  ["mark and code deleted together", 1, "", () => { const L = BASE.split("\n"); fs.writeFileSync(file("a.js"), [...L.slice(0, 2), ...L.slice(5)].join("\n")); }],
  ["whole file deleted", 1, "", rm],
  ["file renamed, code the same", 1, "", () => fs.renameSync(file("a.js"), file("b.js"))],
  ["dropped, with a reason", 0, R, rm],
  ["dropped, reason too short", 1, "WHY-OK(#822): not needed", rm],
  ["dropped, reason for another mark", 1, R.replace("822", "823"), rm],
  ["empty reason, the next line of the PR text does not count", 1, "WHY-OK(#822):\n- [ ] a box of the list with more than eight words in it", rm],
  ["reason only inside a hidden comment", 1, `<!--\n${R}\n-->`, rm],
  ["reason with Windows line ends", 0, `${R}\r\nmore\r`, rm],
  ["main moved the block and was merged in: not this PR's change", 0, "", mainMoved],
  ["a marked file with a non-ASCII name", 1, "", oddName],
  ["a NUL byte makes the file binary", 1, "", nul],
  ["reason as a list item", 0, `- ${R}`, rm],
  ["a comment mark with no WHY-END is warned", 0, "", noEnd, /^::warning::other\.js:2 WHY\(#7\) has no WHY-END: it guards only its own line$/m],
];

for (const [name, code, text, change, out] of CASES) {
  test(name, () => {
    git("checkout", "-f", B); git("clean", "-fd");
    const base = change() || B;
    const head = commit("c");
    fs.writeFileSync(body, `${text}\n`);
    const r = spawnSync(process.execPath, [CHECK, base, head, body], { cwd: repo, env, encoding: "utf8" });
    assert.equal(r.status, code, r.stdout + r.stderr);
    if (code) assert.match(r.stdout, /^RED .*was changed: "Next is a navigation key/m);   // red by the check, not by a crash
    if (out) assert.match(r.stdout, out);
  });
}
