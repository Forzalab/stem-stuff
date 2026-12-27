#!/usr/bin/env node
// why-mark: a PR that changes a marked choice needs a written reason. Usage: ci-why-mark.mjs <base> <head> <file with the PR text>
// CI check why-mark, run by the last step of .github/workflows/nblo.yml (advisory). Smoke: tests/ci-why-mark.test.mjs. No repo imports (runs from a temp copy).
// Mark in code:   WHY(#N): <why>              covers its own line; with WHY-END(#N) further down it covers all lines to there
// Way out, in the PR text, on its own line:   WHY-OK(#N): <reason, 8+ words>, all on that line
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const [base, head, textFile] = process.argv.slice(2);
const git = (...a) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 1 << 28 });
const from = git("merge-base", base, head).trim(), text = (textFile ? readFileSync(textFile, "utf8") : "").replace(/<!--[\s\S]*?(-->|$)/g, "");   // a reason in a hidden comment is no reason
const blocks = (file) => {                                       // read in the OLD version: a PR can not free itself by deleting the mark
  const L = git("show", `${from}:${file}`).split("\n"), out = [];
  L.forEach((l, i) => { const m = l.match(/\bWHY\((#\d+)\):\s*(.*)/); if (!m) return;
    const end = L.findIndex((x, j) => j > i && x.includes(`WHY-END(${m[1]})`));
    out.push({ id: m[1], why: m[2].trim().slice(0, 140), a: i + 1, b: end < 0 ? i + 1 : end + 1 }); });
  return out; };
const okd = (id) => { const m = text.match(new RegExp(`^WHY-OK\\(${id}\\):[ \\t]*(.+)$`, "m")); return !!m && m[1].trim().split(/\s+/).length >= 8 && !/<reason/.test(m[1]); };
let marked = []; try { marked = git("grep", "-lE", "WHY\\(#[0-9]+\\):", from).trim().split("\n").map((x) => x.slice(from.length + 1)); } catch { /* no mark in the repo */ }
let bad = 0, seen = 0;
for (const f of marked) {
  const hunks = [...git("diff", "-U0", "-w", "--no-renames", from, head, "--", f).matchAll(/^@@ -(\d+)(?:,(\d+))? /gm)].map((m) => [+m[1], m[2] === undefined ? 1 : +m[2]]);
  for (const k of blocks(f)) {
    const hit = hunks.some(([s, n]) => (n ? s <= k.b && s + n - 1 >= k.a : s >= k.a && s < k.b));
    if (!hit) continue; seen++;
    if (okd(k.id)) { console.log(`ok    ${f}:${k.a} WHY(${k.id}) changed, reason given`); continue; }
    bad++; console.log(`RED   ${f}:${k.a}-${k.b} WHY(${k.id}) was changed: "${k.why}"\n      It was a choice, not an accident. Keep it, or say why in the PR text: WHY-OK(${k.id}): <reason, 8+ words>`);
  }
}
console.log(`why-mark: ${marked.length} file(s) with marks, ${seen} mark(s) touched, ${bad} without a reason`);
process.exit(bad ? 1 : 0);
