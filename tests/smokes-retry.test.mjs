import { test } from "node:test"; // Retry only failed smokes in a sharded CI run; a hand run never retries.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const SRC = join(dirname(fileURLToPath(import.meta.url)), "smokes.pw.mjs"), SCRATCH = process.env.OC_SCRATCH_DIR || join(process.cwd(), ".scratch");
const ALL = ["a.smoke.mjs", "b.smoke.mjs", "c.smoke.mjs"];
function fixture(t) {
  mkdirSync(SCRATCH, { recursive: true });
  const root = mkdtempSync(join(SCRATCH, "smokes-retry-")), tmp = join(root, "tmp");
  mkdirSync(tmp); copyFileSync(SRC, join(root, "smokes.pw.mjs"));
  for (const n of ALL) writeFileSync(join(root, n),
    `import fs from "node:fs"; fs.appendFileSync(new URL("./ran.log", import.meta.url), ${JSON.stringify(n + "\n")});\n`
    + (n === "b.smoke.mjs" ? `const m = new URL("./fail-once", import.meta.url); if (!fs.existsSync(m)) { fs.writeFileSync(m, "1"); process.exit(1); }\n` : ""));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { tmp, run(shard) {
    writeFileSync(join(root, "ran.log"), "");
    const env = { ...process.env, TMPDIR: tmp }; if (shard) env.SMOKES_SHARD = shard; else delete env.SMOKES_SHARD;
    const r = spawnSync(process.execPath, [join(root, "smokes.pw.mjs")], { encoding: "utf8", env });
    return { ...r, ran: readFileSync(join(root, "ran.log"), "utf8").split("\n").filter(Boolean),
      starts: [...r.stdout.matchAll(/^start (\S+) (\d\d:\d\d:\d\d)$/gm)].map(m => m[1]) };
  } };
}
test("sharded retry runs only the failed file, then the full shard again", (t) => {
  const { tmp, run } = fixture(t), r1 = run("1/1");
  assert.equal(r1.status, 1); assert.deepEqual(r1.ran, ALL); assert.deepEqual(r1.starts, ALL); assert.doesNotMatch(r1.stdout, /^retry: only /m);
  const state = readdirSync(tmp); assert.equal(state.length, 1); assert.match(state[0], new RegExp(`(^|\\D)${process.pid}(\\D|$)`));
  assert.equal(readFileSync(join(tmp, state[0]), "utf8").trim(), "b.smoke.mjs");
  const r2 = run("1/1"); assert.equal(r2.status, 0); assert.deepEqual(r2.ran, ["b.smoke.mjs"]); assert.deepEqual(r2.starts, ["b.smoke.mjs"]);
  assert.match(r2.stdout, /^retry: only b\.smoke\.mjs$/m);
  const r3 = run("1/1"); assert.equal(r3.status, 0); assert.deepEqual(r3.ran, ALL); assert.doesNotMatch(r3.stdout, /^retry: only /m);
});
test("an unknown or empty retry list runs the full shard", (t) => {
  const { tmp, run } = fixture(t); assert.equal(run("1/1").status, 1);
  const state = join(tmp, readdirSync(tmp)[0]);
  for (const body of ["nope.smoke.mjs\n", ""]) {
    writeFileSync(state, body); const r = run("1/1");
    assert.equal(r.status, 0); assert.deepEqual(r.ran, ALL); assert.doesNotMatch(r.stdout, /^retry: only /m);
  }
});
test("without SMOKES_SHARD every run does all 3", (t) => {
  const { tmp, run } = fixture(t), r1 = run(""), r2 = run("");
  assert.equal(r1.status, 1); assert.deepEqual(r1.ran, ALL); assert.equal(r2.status, 0); assert.deepEqual(r2.ran, ALL);
  assert.doesNotMatch(r2.stdout, /^retry: only /m); assert.deepEqual(readdirSync(tmp), []);
});
