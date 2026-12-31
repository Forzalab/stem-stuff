// smokes.pw.mjs (ick-ui orc7, Nov 20): the CI lane for tests/*.smoke.mjs (feature smokes that were run by hand only).
// Runs each one in turn (SMOKES_SHARD=N/M: a part of them); every smoke boots its own server (the port argument is ignored). Exit 1 if any fails.
//   node tests/smokes.pw.mjs [port]
//   node tests/smokes.pw.mjs --part <name>.smoke.mjs   prints the part (1..4) that runs this file, runs nothing (run-all.sh --affected)
//   node tests/smokes.pw.mjs --parts                    prints "<name>.smoke.mjs <part>" for every smoke (gen-auto)
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url));
// SMOKES_SHARD=N/M (run-all.sh PART_ENV smokes@1..4): a part of the smokes. The heavy ones are pinned to their own part (CI, 59e5d2c: the even / odd halves took 940 s and 326 s, because
// mc-tile-type, inputbox-static and ask-align all landed in one); the rest go round-robin by sorted position. No env = all of them.
const PIN = { "mc-tile-type": 0, "inputbox-static": 1, "ask-align": 1, "ask-glass": 2, "mc-align": 2 };   // 0-based part of 4
const [sn, sm] = (process.env.SMOKES_SHARD || "1/1").split("/").map(Number);
const all = readdirSync(HERE).filter(f => f.endsWith(".smoke.mjs")).sort();
const partOf = (f, i, m) => { const b = f.replace(/\.smoke\.mjs$/, ""); return b in PIN && m === 4 ? PIN[b] : i % m; };   // 0-based
if (process.argv[2] === "--parts") {
  all.forEach((f, i) => console.log(`${f} ${partOf(f, i, 4) + 1}`)); process.exit(0);
}
if (process.argv[2] === "--part") {
  const i = all.indexOf(process.argv[3]);
  if (i < 0) { console.error("no such smoke: " + process.argv[3]); process.exit(2); }
  console.log(partOf(all[i], i, 4) + 1); process.exit(0);
}
const files = all.filter((f, i) => sm === 1 || partOf(f, i, sm) === sn - 1);
let bad = 0;
for (const f of files) {
  const t = Date.now(), r = spawnSync(process.execPath, [join(HERE, f)], { stdio: "inherit", timeout: 240e3 });
  const ok = r.status === 0;
  console.log(`${ok ? "ok  " : "FAIL"} ${f} (${((Date.now() - t) / 1e3).toFixed(1)} s)`);
  if (!ok) bad++;
}
console.log(bad ? `smokes: ${bad}/${files.length} failed` : `smokes: all ${files.length} ok`);
process.exit(bad ? 1 : 0);
