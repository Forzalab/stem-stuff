// smokes.pw.mjs (ick-ui orc7, Nov 20): the CI lane for tests/*.smoke.mjs (feature smokes that were run by hand only).
// Runs each one in turn (SMOKES_SHARD=N/M: a part of them); every smoke boots its own server (the port argument is ignored). Exit 1 if any fails.
//   node tests/smokes.pw.mjs [port]
//   node tests/smokes.pw.mjs --part <name>.smoke.mjs   prints the part (1..4) that runs this file, runs nothing (run-all.sh --affected)
//   node tests/smokes.pw.mjs --parts                    prints "<name>.smoke.mjs <part>" for every smoke (gen-auto)
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, existsSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url));
// SMOKES_SHARD=N/M (run-all.sh PART_ENV smokes@1..4): a part of the smokes. The heavy ones are pinned to their own part (CI, 59e5d2c: the even / odd halves took 940 s and 326 s, because
// mc-tile-type, inputbox-static and ask-align all landed in one); the rest go round-robin by sorted position. No env = all of them.
const PIN = { "mc-tile-type": 0, "inputbox-static": 1, "ask-align": 1, "ask-glass": 2, "mc-align": 2, "cluck-pin-keep": 0 };   // 0-based part of 4
const NO_TURN = ["cluck-pin-keep"];   // pinned and not counted in the round-robin: the other smokes stay in the part their CI weight was measured in
const [sn, sm] = (process.env.SMOKES_SHARD || "1/1").split("/").map(Number);
const all = readdirSync(HERE).filter(f => f.endsWith(".smoke.mjs")).sort();
const base = f => f.replace(/\.smoke\.mjs$/, ""), turns = all.filter(f => !NO_TURN.includes(base(f)));
const partOf = (f, m) => { const b = base(f); return b in PIN && m === 4 ? PIN[b] : Math.max(0, turns.indexOf(f)) % m; };   // 0-based
if (process.argv[2] === "--parts") {
  all.forEach(f => console.log(`${f} ${partOf(f, 4) + 1}`)); process.exit(0);
}
if (process.argv[2] === "--part") {
  if (!all.includes(process.argv[3])) { console.error("no such smoke: " + process.argv[3]); process.exit(2); }
  console.log(partOf(process.argv[3], 4) + 1); process.exit(0);
}
const shardFiles = all.filter(f => sm === 1 || partOf(f, sm) === sn - 1);
const state = process.env.SMOKES_SHARD ? join(tmpdir(), `smokes-retry-${process.ppid}-${sn}-${sm}.txt`) : "";
let files = shardFiles, bad = 0, failed = [];
const want = state && existsSync(state) ? new Set(readFileSync(state, "utf8").split(/\s+/).filter(Boolean)) : null; if (want) unlinkSync(state);
if (want && want.size && [...want].every(f => shardFiles.includes(f))) { files = shardFiles.filter(f => want.has(f)); console.log(`retry: only ${files.join(" ")}`); }
for (const f of files) {
  console.log(`start ${f} ${new Date().toTimeString().slice(0, 8)}`);
  const t = Date.now(), r = spawnSync(process.execPath, [join(HERE, f)], { stdio: "inherit", timeout: 240e3 });
  const ok = r.status === 0;
  console.log(`${ok ? "ok  " : "FAIL"} ${f} (${((Date.now() - t) / 1e3).toFixed(1)} s)`);
  if (!ok) { bad++; failed.push(f); }
}
if (state && failed.length) writeFileSync(state, failed.join("\n") + "\n");
console.log(bad ? `smokes: ${bad}/${files.length} failed` : `smokes: all ${files.length} ok`);
process.exit(bad ? 1 : 0);
