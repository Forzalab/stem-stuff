// Smoke / sanity for the BLAST-SCOUR v2 pieces (tools/operations/blast-scour.mjs): model ladder, chunking, bank summary,
// need-file extraction, codemap gate cutoff. Fake fetch only: no network, no paid API (directive 23: smoke + sanity).
import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeLadder, unitsOf, unitKey, packUnits, addFillers, packText, goneWords, spentToday, fuse, callCost, weekPctOf, CAP_PR, costLine, CAP_REPO, summarizeBanks, codemapGate, CODEMAP_CUTOFF, normNeed, extractNeed, codemapPages, callAnthropic, scourChunk, callOpenCode, MAX_TOKENS, UNAVAILABLE, scour, cutPieces, parseAnswer, parseJsonl, quietMs, scrubError, mergeItems, moverSeeds, toJsonl, checkItems } from "../tools/operations/blast-scour.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const okChat = (text) => ({ ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: text } }] }) });
const okClaude = (text) => ({ ok: true, status: 200, text: async () => JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text }] }) });
const bad = (status) => ({ ok: false, status, text: async () => "nope" });
const ANSWER = JSON.stringify({ need_files: [], items: [] });
// fake fetch: handlers by host; `clock.t` advances by `takes[host]` ms per call
function rig(handlers, takes = {}) {
  const clock = { t: 0 }, calls = [];
  const fetchFn = async (url, opts) => {
    const host = new URL(url).host; calls.push({ host, body: JSON.parse(opts.body), headers: opts.headers });
    clock.t += takes[host] || 100;
    const h = handlers[host]; const r = typeof h === "function" ? h(calls.length) : h;
    if (r instanceof Error) throw r; return r;
  };
  return { clock, calls, fetchFn };
}
const KEYS = { OPENCODE_API_KEY: "k1", ANTHROPIC_API_KEY: "k3" };
const newFileDiff = (name, lines) => `diff --git a/${name} b/${name}\nnew file mode 100644\n--- /dev/null\n+++ b/${name}\n@@ -0,0 +1,${lines.length} @@\n${lines.map(l => "+" + l + "\n").join("")}`;
const longFileLines = () => Array.from({ length: 250 }, (_, i) => {
  const tag = `const v${String(i).padStart(3, "0")} = "`;
  return tag + "x".repeat(79 - tag.length - 2) + "\";";
});
const chunkOfPrompt = (p) => p.slice(p.indexOf("Diff chunk:\n") + "Diff chunk:\n".length);

test("ladder: opencode flash answers first, with the session header and a log-able rung", async () => {
  const r = rig({ "opencode.ai": okChat(ANSWER) });
  const out = await makeLadder({ env: KEYS, fetchFn: r.fetchFn, clock: () => r.clock.t })([{ role: "user", content: "x" }]);
  assert.equal(out.rung, "opencode-dsf");
  assert.equal(r.calls[0].headers["x-opencode-session"], "blast-scour");
  assert.equal(r.calls[0].body.model, "deepseek-v4.1-flash");
});

test("ladder: flash fails -> glm; all fail = allFailed", async () => {
  let r = rig({ "opencode.ai": (n) => (n === 1 ? bad(503) : okChat(ANSWER)), "openrouter.ai": okChat(ANSWER) });
  let out = await makeLadder({ env: KEYS, fetchFn: r.fetchFn, clock: () => r.clock.t })([]);
  assert.equal(out.rung, "opencode-glm");
  assert.deepEqual(r.calls.map(c => c.body.model), ["deepseek-v4.1-flash", "glm-5.4"]);
  assert.equal(r.calls.some(c => c.host === "openrouter.ai"), false, "the OpenRouter rung is gone");
  r = rig({ "opencode.ai": bad(500), "openrouter.ai": okChat(ANSWER) });
  await assert.rejects(makeLadder({ env: KEYS, fetchFn: r.fetchFn, clock: () => r.clock.t })([]), (e) => e.allFailed === true);
  assert.equal(r.calls.some(c => c.host === "openrouter.ai"), false, "the OpenRouter rung is gone");
});

test("ladder: a rung whose key is missing is skipped with one log line", async () => {
  const logs = [], r = rig({ "opencode.ai": okChat(ANSWER) });
  const ladder = makeLadder({ env: { OPENCODE_API_KEY: "k1" }, fetchFn: r.fetchFn, log: (s) => logs.push(s), slowMs: -1, clock: () => r.clock.t });
  assert.equal((await ladder([])).rung, "opencode-dsf");
  assert.equal((await ladder([])).rung, "opencode-dsf");
  assert.equal(logs.filter(l => /rung sonnet skipped: CLAUDE_CODE_OAUTH_TOKEN and ANTHROPIC_API_KEY is not set/.test(l)).length, 1);
  assert.equal(r.calls.length, 2);
});

test("ladder: a DeepSeek call > 60 s flips later calls (chunks) to Sonnet; Sonnet failure falls back to light", async () => {
  let claude = okClaude(ANSWER);
  const r = rig({ "opencode.ai": okChat(ANSWER), "api.anthropic.com": () => claude }, { "opencode.ai": 61000 });
  const ladder = makeLadder({ env: KEYS, fetchFn: r.fetchFn, clock: () => r.clock.t });
  assert.equal((await ladder([])).rung, "opencode-dsf", "the slow call itself is kept");
  const second = await ladder([{ role: "system", content: "S" }, { role: "user", content: "U" }]);
  assert.equal(second.rung, "sonnet");
  const c = r.calls.find(x => x.host === "api.anthropic.com");
  assert.deepEqual([c.body.model, c.body.output_config, c.body.system, c.headers["x-api-key"], c.headers["anthropic-version"]], ["claude-sonnet-5-5", { effort: "medium" }, "S", "k3", "2023-06-01"]);
  assert.deepEqual(c.body.messages, [{ role: "user", content: "U" }]);
  claude = bad(529);
  assert.equal((await ladder([])).rung.startsWith("opencode"), true, "Sonnet down -> light ladder");
});

test("ladder: a DeepSeek call that times out after > 60 s goes to Sonnet in the same call", async () => {
  const r = rig({ "opencode.ai": new Error("timeout"), "api.anthropic.com": okClaude(ANSWER) }, { "opencode.ai": 120000 });
  const out = await makeLadder({ env: KEYS, fetchFn: r.fetchFn, clock: () => r.clock.t })([]);
  assert.equal(out.rung, "sonnet");
  assert.equal(r.calls.filter(c => c.body.model === "glm-5.4").length, 0, "glm skipped: straight to the heavy rung");
});

test("callAnthropic: a refusal is an error", async () => {
  const f = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ stop_reason: "refusal", content: [] }) });
  await assert.rejects(callAnthropic([{ role: "user", content: "x" }], { key: "k", fetchFn: f }), /refused/);
});

test("scourChunk: logs rung + secs, and a need is answered with the named section only", async () => {
  const file = ["// head", "/* == §a == one == */", "const x = 1;", "/* == §b == two == */", "const y = 2;"].join("\n");
  const seen = [];
  const answers = [JSON.stringify({ need_files: [{ file: "client/x.js", section: "§b" }], items: [] }), ANSWER];
  const api = async (m) => { seen.push(m); return { text: answers.shift(), rung: "opencode-dsf", secs: 1.5 }; };
  const r = await scourChunk({ chunk: "diff --git a/client/a.css b/client/a.css\n", fileList: ["client/x.js", "CODEMAP.md"], known: [], diffFiles: ["client/a.css"], readFile: (p) => (p === "client/x.js" ? file : "MAP"), api, codemap: "=== CODEMAP.md\nMAP" });
  assert.deepEqual([r.rung, r.secs], ["opencode-dsf", 3]);
  assert.match(seen[0][1].content, /^Repo file list \(2 paths\):\nclient\/x\.js\nCODEMAP\.md\n\nCODEMAP \(/, "first turn leads with the file list (same for every chunk = prefix cache), then the codemap");
  assert.equal(seen[0][1].content.includes("const x"), false, "no source code in the first turn");
  const last = seen[1][seen[1].length - 1].content;
  assert.equal(last.includes("4| /* == §b"), true, "section numbered with its real file line");
  assert.equal(last.includes("const x = 1"), false, "other sections are not sent");
});

test("need extraction: section, line range, bare path = header only", () => {
  const t = Array.from({ length: 200 }, (_, i) => (i === 9 ? "// == §s1 ==" : i === 19 ? "// == §s2 ==" : `l${i + 1}`)).join("\n");
  assert.deepEqual(normNeed("a/b.js:5-9"), { file: "a/b.js", lines: [5, 9] });
  assert.deepEqual(normNeed("a/b.js#§s1"), { file: "a/b.js", section: "§s1" });
  const s = extractNeed(t, { file: "f", section: "§s1" });
  assert.deepEqual([s.start, s.text.split("\n").length], [10, 10]);
  assert.equal(extractNeed(t, { file: "f", lines: [100, 105] }).text, "l100\nl101\nl102\nl103\nl104\nl105");
  assert.equal(extractNeed(t, { file: "f" }).text.split("\n").length, 60);
  assert.equal(extractNeed(t, { file: "f", lines: [1, 9999] }).text.split("\n").length, 200 > 400 ? 400 : 200, "range clamps to the file");
  assert.match(extractNeed(t, { file: "f", section: "§nope" }).label, /not found/);
});

test("codemapPages: CODEMAP.md plus only the pages that list a changed file or its dir", () => {
  const pages = { "CODEMAP.md": "ROOT", "codemap/ci.md": "| `tools/operations/x.mjs` | y |", "codemap/ui.md": "| `client/app.js` |", "codemap/glossary.md": "`tools/operations/x.mjs`" };
  const out = codemapPages({ files: ["tools/operations/x.mjs"], fileList: Object.keys(pages), readFile: (p) => pages[p] });
  assert.equal(out.includes("=== CODEMAP.md\nROOT") && out.includes("=== codemap/ci.md") && !out.includes("codemap/ui.md") && !out.includes("glossary"), true);
});

test("units: nothing is dropped, an edit at the top of a new file moves no later unit, packs respect the cap", () => {
  const file = (n, lines) => `diff --git a/${n} b/${n}\nnew file mode 100644\n--- /dev/null\n+++ b/${n}\n@@ -0,0 +1,${lines.length} @@\n${lines.map(l => "+" + l + "\n").join("")}`;
  const L = Array.from({ length: 900 }, (_, i) => `const v${i} = "line number ${i} of a long new file";`), a = unitsOf(file("client/a.js", L), 8000);
  assert.equal(a.map(u => u.body).join(""), L.map(l => "+" + l + "\n").join(""), "every line of a change over the cap is in a unit");
  const b = unitsOf(file("client/a.js", ["// new top line", ...L]), 8000), old = new Set(a.map(u => u.body));
  assert.ok(a.length > 5 && b.filter(u => !old.has(u.body)).length === 1, "only the first unit is new");
  const long = unitsOf(file("client/b.js", ["x".repeat(20000)]), 8000);
  assert.ok(long.every(u => u.body.length <= 8001) && long.map(u => u.body.replace(/^\+/, "")).join("").trim().length === 20000, "one giant line is split, not cut");
  const packs = packUnits([...a, ...unitsOf(file("client/c.js", ["1"]), 8000)], 8000);
  assert.ok(packs.every(p => packText(p).length <= 8200), String(packs.map(p => packText(p).length)));
  assert.equal(packs.flat().length, a.length + 1, "every unit is in a pack");
  assert.deepEqual(packUnits(a, 8000).flat(), a, "a new file beyond 8000 sends every unit");
  const edited = unitsOf(file("client/a.js", L).replace("new file mode 100644\n", ""), 8000);
  assert.deepEqual(packUnits(edited, 8000).flat(), edited, "an edited file is sent whole");
  assert.equal(a.some(u => u.head.includes("new file mode")) && edited.every(u => !u.head.includes("new file mode")), true, "new-file and edited-file units differ");
  const u1 = { file: "a", head: "", at: "", body: "x".repeat(50) }, md = { file: "n.md", head: "", at: "", body: "y".repeat(40) };
  assert.deepEqual(addFillers([[u1]], [md, md], 100).map(p => p.length), [2], "docs fill the room left, never a call of their own");
  assert.equal(packUnits([{ file: "a", head: "", at: "", body: "1" }, { file: "b", head: "", at: "", body: "2", fails: 1 }, { file: "c", head: "", at: "", body: "3" }], 99).length, 3, "a unit that failed goes alone");
});

test("a 20,000-char new file: every line is in a prompt, each piece fits, and a giant line loses no text", async () => {
  const L = longFileLines(), prompts = [], logs = [];
  const run = async (lines) => {
    prompts.length = 0; logs.length = 0;
    const r = await scour({ pr: "8", headSha: "a".repeat(40), baseSha: "b", now: 0, model: "m", existingText: "", blastJson: null,
      diff: newFileDiff("client/new.js", lines), fileList: [], readFile: () => "", labels: [], sameCode: () => false, chunkChars: 8000, sleep: async () => {},
      api: async (m) => { prompts.push(m[m.length - 1].content); return ANSWER; }, log: (l) => logs.push(l) });
    return { r, chunks: prompts.map(chunkOfPrompt), cutLines: logs.filter(l => l.includes("cut pieces")) };
  };
  const { r, chunks, cutLines } = await run(L);
  assert.equal(r.ok, true);
  assert.deepEqual(cutLines, ["scour: cut pieces: 0"], "the job log says once that nothing was cut");
  assert.ok(chunks.every(c => c.length <= 8000), "no prompt chunk over the piece size: " + chunks.map(c => c.length));
  assert.ok(L.every(l => prompts.join("\n").includes("+" + l)), "every line of the new file is in at least one prompt");
  assert.ok(prompts.length >= 3, `20,000 chars need at least 3 pieces of 8,000, got ${prompts.length}`);
  const g = await run(["Q".repeat(20000)]);
  assert.equal(g.r.ok, true);
  assert.equal(g.chunks.join("").split("Q").length - 1, 20000, "no text of a line longer than a piece is lost");
  assert.deepEqual(g.cutLines, ["scour: cut pieces: 0"], "a line sent in parts is not a cut");
});

test("cut pieces: a planted cut is counted from the prompt texts, per change; a run that leaves a piece out logs it", async () => {
  const L = longFileLines(), diff = newFileDiff("client/new.js", L) + newFileDiff("client/b.js", ["{", "}"]);
  const whole = packUnits(unitsOf(diff, 8000), 8000).map(packText);
  assert.deepEqual(cutPieces(diff, whole), { code: [], docs: [] });
  assert.deepEqual(cutPieces(diff, [diff.slice(0, 8000), newFileDiff("client/b.js", ["{", "}"])]).code, ["client/new.js"], "the old cut at 8,000 characters");
  assert.deepEqual(cutPieces(diff, whole.map((t, i) => (i === whole.length - 1 ? t.replace("+}\n", "") : t))).code, ["client/b.js"], "one lost line");
  assert.deepEqual(cutPieces(newFileDiff("client/q.js", ["Q".repeat(20000)]), ["+" + "Q".repeat(7999)]).code, ["client/q.js"], "the rest of a giant line is lost");
  assert.deepEqual(cutPieces(newFileDiff("a.md", ["x", "y"]), ["+x\n"]), { code: [], docs: ["a.md"] });
  // whole run: the piece with MARK fails twice, so the third run does not send it
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "blast-scour-cut-")); L[120] = "const MARK = 1;".padEnd(79);
  try {
    let logs;
    for (let i = 0; i < 3; i++) {
      logs = [];
      await scour({ pr: "8", headSha: "a".repeat(40), baseSha: "b", now: 0, model: "m", existingText: "", blastJson: null, diff: newFileDiff("client/new.js", L), fileList: [], readFile: () => "",
        labels: [], sameCode: () => false, chunkChars: 8000, cacheDir, sleep: async () => {}, log: (l) => logs.push(l), api: async (m) => ({ text: chunkOfPrompt(m[1].content).includes("const MARK") ? "not json" : ANSWER, rung: "fake", secs: 1 }) });
    }
    assert.deepEqual(logs.filter(l => l.includes("cut pieces")), ["scour: cut pieces: 1 (client/new.js)"]);
  } finally { fs.rmSync(cacheDir, { recursive: true, force: true }); }
});

test("a failed piece of a 20,000-char new file is red with its reason; the next run pays only for that piece", async () => {
  const L = longFileLines(); L[10] = "const EARLY_OK = 1;".padEnd(79); L[120] = "const FAIL_PIECE_REASON = 1;".padEnd(79); L[240] = "const LATE_OK = 1;".padEnd(79);
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "blast-scour-ac3-"));
  try {
    const base = { pr: "8", headSha: "a".repeat(40), baseSha: "b", now: 0, model: "m", existingText: "", blastJson: null, diff: newFileDiff("client/new.js", L),
      fileList: [], readFile: () => "", labels: [], sameCode: () => false, chunkChars: 8000, cacheDir, sleep: async () => {} };
    const api1 = async (m) => {
      const c = chunkOfPrompt(m[m.length - 1].content);
      if (c.includes("FAIL_PIECE_REASON")) throw new Error("PIECE_FAIL_REASON");
      return ANSWER;
    };
    const r1 = await scour({ ...base, api: api1 });
    assert.equal(r1.ok, false, "a failed piece makes the run not ok");
    assert.equal(r1.unavailable.startsWith(UNAVAILABLE), true, "the fallback text stays first");
    assert.match(r1.unavailable, /piece \d+\/\d+ failed: PIECE_FAIL_REASON/, "r.unavailable names the failed piece and the error");
    const second = [];
    const api2 = async (m) => { second.push(chunkOfPrompt(m[m.length - 1].content)); return ANSWER; };
    const r2 = await scour({ ...base, api: api2 });
    assert.equal(r2.ok, true, "the next run finishes");
    assert.equal(second.length, 1, "the next run pays only for the failed piece");
    assert.ok(second[0].includes("FAIL_PIECE_REASON"), "the retried piece is the failed one");
    assert.equal(second[0].includes("EARLY_OK") || second[0].includes("LATE_OK"), false, "finished pieces are replayed from the store");
  } finally { fs.rmSync(cacheDir, { recursive: true, force: true }); }
});

test("goneWords: names, sizes and file names a diff takes away, not what the file still has", () => {
  const u = { file: "client/a.css", head: "diff --git a/client/a.css b/client/a.css\n", body: "-.old-card{width:16px;color:red}\n+.new-card{width:20px;color:red}\n" };
  assert.deepEqual(goneWords(u, ".new-card{width:20px;color:red}"), ["old-card", "16px"]);
  assert.deepEqual(goneWords({ file: "client/old.js", head: "deleted file mode 100644\n", body: "" }, ""), ["old.js"]);
});

test("bank summary: codes added / removed / changed + field names, no raw text", () => {
  const diff = [
    "diff --git a/server/data/banks/BANK_X.json b/server/data/banks/BANK_X.json", "--- a/server/data/banks/BANK_X.json", "+++ b/server/data/banks/BANK_X.json",
    "@@ -1,3 +1,10 @@", ' {', '+  "code": "X_NEW",', '+  "title": "SECRET RAW TEXT",', '+  "type": "mc",',
    "@@ -50,6 +57,6 @@", '   "code": "X_OLD_EDIT",', '-  "title": "before",', '+  "title": "after",', '+  "explain": "added field",',
    "@@ -90,4 +90,0 @@", '-  "code": "X_GONE",', '-  "title": "bye",',
    "diff --git a/client/a.css b/client/a.css", "@@ -1 +1 @@", "-a", "+b", "",
  ].join("\n");
  const out = summarizeBanks(diff);
  assert.match(out, /added \(1\): X_NEW/);
  assert.match(out, /removed \(1\): X_GONE/);
  assert.match(out, /changed \(1\): X_OLD_EDIT\{title,explain\}/);
  assert.match(out, /field names touched: .*title/);
  assert.equal(out.includes("SECRET RAW TEXT"), false);
  assert.equal(out.includes("diff --git a/client/a.css b/client/a.css\n@@ -1 +1 @@\n-a\n+b"), true, "non-bank hunks untouched");
});

test("codemap gate: red only for a code PR created after the cutoff with no codemap change", () => {
  const after = new Date(Date.parse(CODEMAP_CUTOFF) + 3600e3).toISOString(), before = new Date(Date.parse(CODEMAP_CUTOFF) - 3600e3).toISOString();
  const g = (files, createdAt) => codemapGate({ files, createdAt }).state;
  assert.equal(g(["client/app.js"], after), "fail");
  assert.equal(g(["server/serve.py"], after), "fail");
  assert.equal(g(["tools/operations/x.mjs"], after), "fail");
  assert.equal(g(["client/app.js", "codemap/drill.md"], after), "pass");
  assert.equal(g(["client/app.js", "CODEMAP.md"], after), "pass");
  assert.equal(g(["client/app.js"], before), "skip", "older PR: not gated");
  assert.equal(g(["client/app.js"], CODEMAP_CUTOFF), "skip", "created exactly at the cutoff is not after it");
  assert.equal(g(["server/data/problems.json", "README.md", "server/x.json"], after), "pass", "non-code files");
  assert.equal(codemapGate({ files: ["client/a.js"], createdAt: after, author: "dependabot[bot]" }).state, "skip");
  assert.equal(g(["client/app.js"], ""), "skip");
});

test("output budget: max_tokens 300000 by default, SCOUR_MAX_TOKENS overrides, effort untouched", async () => {
  assert.equal(MAX_TOKENS, 300000);
  let r = rig({ "opencode.ai": okChat(ANSWER) });
  await makeLadder({ env: KEYS, fetchFn: r.fetchFn, clock: () => r.clock.t })([]);
  assert.equal(r.calls[0].body.max_tokens, 300000);
  r = rig({ "opencode.ai": okChat(ANSWER) });
  const was = process.env.SCOUR_EFFORT; process.env.SCOUR_EFFORT = "max";   // CI sets max (tests.yml); the cap change must not touch it
  try { await makeLadder({ env: { ...KEYS, SCOUR_MAX_TOKENS: "120000" }, fetchFn: r.fetchFn, clock: () => r.clock.t })([]); }
  finally { if (was === undefined) delete process.env.SCOUR_EFFORT; else process.env.SCOUR_EFFORT = was; }
  assert.deepEqual([r.calls[0].body.max_tokens, r.calls[0].body.reasoning_effort], [120000, "max"]);
});

test("output budget: a 4xx 'max_tokens too large' retries once at the cap the error names, logged", async () => {
  const tooBig = { ok: false, status: 400, text: async () => JSON.stringify({ error: { message: "max_tokens is too large: 300000. This model supports at most 65536 completion tokens." } }) };
  const logs = [], r = rig({ "opencode.ai": (n) => (n === 1 ? tooBig : okChat(ANSWER)) });
  const out = await callOpenCode([], { key: "k1", model: "m", baseUrl: "https://opencode.ai/x", fetchFn: r.fetchFn, maxTokens: 300000, log: (s) => logs.push(s) });
  assert.equal(out, ANSWER);
  assert.deepEqual(r.calls.map(c => c.body.max_tokens), [300000, 65536]);
  assert.equal(logs.filter(l => /refused max_tokens=300000 \(HTTP 400\); retrying once with max_tokens=65536/.test(l)).length, 1);
  const r2 = rig({ "opencode.ai": tooBig });   // still too large after the retry: one retry only, then the error
  await assert.rejects(callOpenCode([], { key: "k1", model: "m", baseUrl: "https://opencode.ai/x", fetchFn: r2.fetchFn, maxTokens: 300000 }), /HTTP 400/);
  assert.equal(r2.calls.length, 2);
  const r3 = rig({ "opencode.ai": bad(400) });   // a 4xx that names no cap: no retry
  await assert.rejects(callOpenCode([], { key: "k1", model: "m", baseUrl: "https://opencode.ai/x", fetchFn: r3.fetchFn }), /HTTP 400/);
  assert.equal(r3.calls.length, 1);
});

test("empty reply: finish_reason + usage in one logged line, never the key", async () => {
  const empty = { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: "", reasoning_content: "fake-oc-xyz thinking" }, finish_reason: "length" }], usage: { prompt_tokens: 900, completion_tokens: 32000, completion_tokens_details: { reasoning_tokens: 31990 } } }) };
  const logs = [], r = rig({ "opencode.ai": empty });
  await assert.rejects(makeLadder({ env: { OPENCODE_API_KEY: "fake-oc-xyz", SCOUR_HEAVY: "off" }, fetchFn: r.fetchFn, log: (s) => logs.push(s), clock: () => r.clock.t })([]), (e) => e.allFailed === true);
  const line = logs.find(l => /no message content/.test(l));
  assert.match(line, /finish_reason=length prompt_tokens=900 completion_tokens=32000 reasoning_tokens=31990/);
  assert.equal(line.includes("\n"), false, "one line");
  assert.equal(logs.join("\n").includes("fake-oc-xyz"), false, "no key in the logs");
});

test("wrong shape: one retry, first 300 chars of the bad reply logged", async () => {
  const badShape = JSON.stringify({ need_files: [], items: "x".repeat(400) });
  const replies = [badShape, ANSWER], logs = []; let calls = 0;
  const api = async () => { calls++; return { text: replies.shift(), rung: "opencode-dsf", secs: 1 }; };
  const r = await scourChunk({ chunk: "diff --git a/client/a.css b/client/a.css\n", fileList: ["client/a.css"], known: [], diffFiles: ["client/a.css"], readFile: () => "", api, log: (s) => logs.push(s), sleep: async () => {} });
  assert.deepEqual([calls, r.items], [2, []]);
  const line = logs.find(l => /bad reply shape \(items is not a list\), retrying once; first 300 chars: /.test(l));
  assert.ok(line, logs.join("\n"));
  assert.equal(line.endsWith(JSON.stringify(badShape.slice(0, 300))), true);
  calls = 0; const api2 = async () => { calls++; return badShape; };   // still wrong: 2 calls total, then the error
  await assert.rejects(scourChunk({ chunk: "x", fileList: [], known: [], diffFiles: [], readFile: () => "", api: api2, sleep: async () => {} }), /items is not a list/);
  assert.equal(calls, 2);
});

test("scourChunk: a need_files-only reply (no items) asks for files and continues", async () => {
  const file = ["// head", "const x = 1;", "const y = 2;"].join("\n");
  const seen = [];
  const api = async (m) => {
    seen.push(m);
    const last = m[m.length - 1].content;
    const text = last.includes("Contents of the files you asked for")
      ? ANSWER
      : JSON.stringify({ need_files: [{ file: "client/x.js", lines: [1, 1] }] });
    return { text, rung: "opencode-dsf", secs: 1 };
  };
  const r = await scourChunk({ chunk: "diff --git a/client/a.css b/client/a.css\n", fileList: ["client/x.js"], known: [], diffFiles: ["client/a.css"], readFile: () => file, api, sleep: async () => {} });
  assert.equal(seen.length, 2, "first reply parsed, files fetched, then final model call");
  assert.match(seen[1][seen[1].length - 1].content, /1\| \/\/ head/);
  assert.deepEqual(r.items, []);
});

test("parseAnswer: missing items with empty need_files, or non-array items, still throws", () => {
  const opts = { fileList: ["a.js"], diffFiles: ["a.css"] };
  for (const reply of [
    { need_files: [] },
    { need_files: [], items: null },
    { need_files: [], items: "x" },
    { need_files: [{ file: "a.js", lines: [1, 2] }], items: null },
    { need_files: [{ file: "a.js", lines: [1, 2] }], items: {} },
  ]) assert.throws(() => parseAnswer(JSON.stringify(reply), opts), /items is not a list/, JSON.stringify(reply));
});

test("scour unavailable: the error names the box-seat DeepSeek fallback and scour-ok-tony", async () => {
  assert.match(UNAVAILABLE, /manual box-seat r1\/r2\/r3 DeepSeek scour, then Tony's scour-ok-tony tag/);
  const r = await scour({ pr: "1", headSha: "a".repeat(40), baseSha: "b", now: Date.now(), model: "m", existingText: "", blastJson: null, diff: "diff --git a/client/a.js b/client/a.js\n+x\n", fileList: [], readFile: () => "", labels: [], sameCode: () => false, api: null });
  assert.equal(r.ok, false);
  assert.equal(r.unavailable.startsWith(UNAVAILABLE), true);
});

test("default transport: uses node:http(s), not global fetch/undici, and returns the chat answer", async () => {
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => { body += c; });
    req.on("end", () => {
      const j = JSON.parse(body);
      assert.equal(j.max_tokens, MAX_TOKENS);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content: ANSWER } }] }));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const original = globalThis.fetch;
  globalThis.fetch = () => { throw new Error("global fetch/undici must not be used"); };
  try {
    const out = await callOpenCode([{ role: "user", content: "x" }], { key: "k1", model: "m", baseUrl: `http://127.0.0.1:${server.address().port}`, timeoutMs: 5000 });
    assert.equal(out, ANSWER);
  } finally {
    globalThis.fetch = original;
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("default transport: timeoutMs aborts a hanging response promptly (no 300 s undici cap)", async () => {
  const server = createServer((req, res) => {
    req.resume();
    res.writeHead(200, { "content-type": "application/json" });
    res.write("{");   // headers + partial body, never finishes
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const t0 = Date.now();
  try {
    await assert.rejects(
      callOpenCode([{ role: "user", content: "x" }], { key: "k1", model: "m", baseUrl: `http://127.0.0.1:${server.address().port}`, timeoutMs: 150 }),
      (err) => /timeout|abort/i.test(String((err && err.message) || err)),
    );
    assert.ok(Date.now() - t0 < 2500, "aborted at the requested timeout, not the old 300 s wall");
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("full findings log: --check prints a long finding in full between BEGIN/END markers", () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "blast-scour-log-"));
  const long = {
    id: "0123456789abcdef0123456789abcdef01234567",
    file: "tests/" + "long-file-name-".repeat(8) + ".pw.mjs",
    anchor: "--token-" + "anchor-".repeat(12),
    kind: "layout-math",
    cause: "cause " + "C".repeat(160),
    source: "llm",
    cause_files: ["client/app.css"],
    cause_hash: "",
    scoured_sha: "a".repeat(40),
    status: "open",
    reason: "reason " + "R".repeat(180),
    by: "",
    ts: "",
    hits: [{ line: 42, snippet: "const x = '" + "S".repeat(240) + "';", why: "why " + "W".repeat(140) }],
  };
  try {
    fs.mkdirSync(path.join(repo, ".blast"), { recursive: true });
    fs.writeFileSync(path.join(repo, ".blast", "pr-1.jsonl"), JSON.stringify({ meta: "blast-scour", scoured_sha: "a".repeat(40), base_sha: "b".repeat(40), ts: "2026-12-21T00:00:00Z", model: "m", pr: "1" }) + "\n" + JSON.stringify(long) + "\n");
    const r = spawnSync(process.execPath, [path.join(HERE, "../tools/operations/blast-scour.mjs"), "--repo", repo, "--pr", "1", "--check"], { encoding: "utf8" });
    assert.equal(r.status, 1, "an open item still blocks --check");
    const begin = "----- BEGIN BLAST-SCOUR FINDINGS (full JSONL) -----";
    const end = "----- END BLAST-SCOUR FINDINGS (full JSONL) -----";
    const start = r.stdout.indexOf(begin), stop = r.stdout.indexOf(end);
    assert.ok(start >= 0 && stop > start, r.stdout);
    const rows = r.stdout.slice(start + begin.length, stop).trim().split("\n");
    assert.deepEqual(rows.map((l) => JSON.parse(l)), [long], "the full JSONL row is printed verbatim between the markers");
    for (const text of [long.file, long.anchor, long.cause, long.reason, long.hits[0].snippet, long.hits[0].why]) {
      assert.equal(r.stdout.includes(text), true, `full field present: ${text.slice(0, 40)}`);
    }
    assert.ok(long.cause.length > 44 && long.reason.length > 50 && long.hits[0].snippet.length > 200, "test fields exceed the table caps");
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("unit store: a read unit is replayed without a call; another model, or an unreadable store, reads again", async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "blast-scour-cache-")), blocker = path.join(cacheDir, "a-file");
  try {
    const files = { "client/x.js": "// head\nconst inner = r - 4;\n" };
    const item = { file: "client/x.js", anchor: "inner", kind: "layout-math", cause: "--r 16->20", cause_file: "client/a.css", hits: [{ line: 2, snippet: "const inner = r - 4;", why: "assumes old radius" }] };
    let calls = 0; const logs = [], n = (r) => r.items.filter(x => x.source === "llm").length;
    const base = { pr: "5", headSha: "a".repeat(40), baseSha: "b".repeat(40), now: 0, model: "m1", existingText: "", blastJson: null, diff: "diff --git a/client/a.css b/client/a.css\n@@ -1 +1 @@\n-a\n+b\n", fileList: ["client/x.js"], readFile: (p) => files[p] || "", cacheDir, sleep: async () => {}, log: (s) => logs.push(s),
      api: async () => { calls++; return { text: JSON.stringify({ need_files: [], items: [item] }), rung: "opencode-dsf", secs: 0.1 }; } };
    assert.deepEqual([n(await scour(base)), n(await scour(base)), n(await scour({ ...base, headSha: "c".repeat(40), fileList: ["client/x.js", "client/y.js"] })), calls], [1, 1, 1, 1], "another head or file list pays nothing");
    files["client/x.js"] = "// head\n"; assert.equal(n(await scour(base)), 0, "a replayed finding whose line is gone is dropped"); files["client/x.js"] = "// head\nconst inner = r - 4;\n";
    await scour({ ...base, model: "m2" }); assert.equal(calls, 2, "another model reads again");
    for (const f of fs.readdirSync(cacheDir)) fs.writeFileSync(path.join(cacheDir, f), "not json");
    assert.equal((await scour(base)).ok, true); assert.equal(calls, 3, "an unreadable store reads again");
    fs.writeFileSync(blocker, "x"); assert.equal((await scour({ ...base, cacheDir: blocker })).ok, true, "a store that cannot be written never fails the run");
    assert.ok(logs.some(l => /unit store write failed/.test(l)));
  } finally { fs.rmSync(cacheDir, { recursive: true, force: true }); }
});

test("a mark reopens when the diff of its cause file changed, not on a new head; an open finding survives without a commit", async () => {
  const d = (n) => `diff --git a/client/a.css b/client/a.css\n@@ -${n} +${n} @@\n-a\n+b${n === 9 ? "9" : ""}\n`;
  const item = { file: "client/x.js", anchor: "inner", kind: "assert", cause: "c", cause_file: "client/a.css", hits: [{ line: 1, snippet: "use(a)", why: "w" }] };
  let items = [item];
  const go = (diff, existingText, openText = "") => scour({ pr: "5", headSha: "a", baseSha: "b", now: 0, model: "m", existingText, openText, blastJson: null, diff, fileList: ["client/x.js"], readFile: () => "use(a)\n", sleep: async () => {}, api: async () => JSON.stringify({ need_files: [], items }) });
  const first = await go(d(1), ""), marked = first.text.replace('"status":"open","reason":""', '"status":"false-positive","reason":"ok"');
  items = [];
  assert.equal((await go(d(1), "", first.text)).items[0].status, "open", "not committed, not found again: still open");
  assert.equal((await go(d(5), marked, first.text)).items[0].status, "false-positive", "same change at another line: the mark holds");
  assert.equal((await go(d(9), marked, first.text)).items[0].status, "open", "the cause changed: open again");
});

test("budget: spend is read from the saved entry names; every cap stops, an unreadable counter is no zero", () => {
  const now = Date.parse("2026-12-22T12:00:00Z"), e = (key, h) => ({ key, created_at: new Date(now - h * 36e5).toISOString() });
  const json = JSON.stringify({ actions_caches: [e("blast-scour-v2-7-11-1-c30", 1), e("blast-scour-v2-7-12-1-c45", 23), e("blast-scour-v2-7-9-1-c900", 25), e("blast-scour-v2-77-13-1-c100", 2), e("npm-x-c999", 1)] });
  const s = spentToday({ json, pr: 7, now });
  assert.deepEqual([s.pr.toFixed(2), s.repo.toFixed(2)], ["0.75", "1.75"]);
  assert.deepEqual([spentToday({ json: "unreadable", pr: 7, now }), spentToday({ json: "{}", pr: 7, now })], [null, null]);
  assert.equal(fuse({ spent: s, run: 0 }), "");
  assert.match(fuse({ spent: s, run: CAP_PR - 0.75 }), /^this PR spent \$3\.00 in 24 h/);
  assert.match(fuse({ spent: { pr: 0, repo: CAP_REPO }, run: 0 }), /^all PRs spent/);
  assert.match(fuse({ spent: s, run: 0, weekPct: 99 }), /week is 99% used/);
  assert.equal(fuse({ spent: s, run: 0, weekPct: 98 }), "", "98% of the week still goes on");
  assert.match(fuse({ spent: null, run: 0 }), /neither/);
  assert.equal(fuse({ spent: null, run: 0, weekPct: 10 }), "");
  assert.match(fuse({ spent: null, run: CAP_PR, weekPct: 10 }), /this run spent/);
  assert.deepEqual([CAP_PR, CAP_REPO], [3, 15], "$ in 24 h: one PR, all PRs (Tony, Dec 31 2026)");
  const spent = { pr: 1.03, repo: 14 };
  assert.equal(fuse({ spent, run: 0.9 }), "", "under both caps: goes on");
  assert.match(fuse({ spent, run: 1 }), /^all PRs spent \$15\.00 in 24 h \(cap \$15\.00\)/);
  assert.match(fuse({ spent, run: 2 }), /^this PR spent \$3\.03 in 24 h \(cap \$3\.00\)/);
  assert.match(costLine({ spent, run: 0 }), /limits \$3\.00 and \$15\.00/);
  const page = (w) => weekPctOf({ usage: { weekly: w } });
  assert.deepEqual([page({ status: "ok", percent: 12 }), page({ status: "limited", percent: 12 }), page({ status: "ok" }), weekPctOf({}), weekPctOf(null)], [12, null, null, null, null], "anything unknown is no zero");
  const usage = { prompt_tokens: 1e6, prompt_cache_hit_tokens: 5e5, completion_tokens: 1e6 };
  assert.equal(callCost({ usage, at: now }).toFixed(4), "0.6765"); assert.equal(callCost({ usage, at: Date.parse("2026-12-22T07:00:00Z") }).toFixed(3), "1.353", "peak hours count double");
  assert.ok(callCost({ secs: 600, at: now }) > 0.04, "a call that timed out is counted");
});

test("run caps: repo-day $15 and week 99% stop scour red before paying, keeping the cap text", async () => {
  const base = { pr: "8", headSha: "a".repeat(40), baseSha: "b", now: 0, model: "m", existingText: "", blastJson: null,
    diff: "diff --git a/client/a.js b/client/a.js\n@@ -1 +1 @@\n-a\n+b\n", fileList: [], readFile: () => "", labels: [], sameCode: () => false, sleep: async () => {} };
  for (const c of [
    { label: "repo day", spent: { pr: 0, repo: CAP_REPO }, weekPct: null, text: /all PRs spent \$15\.00 in 24 h \(cap \$15\.00\)/ },
    { label: "week 99%", spent: { pr: 0, repo: 0 }, weekPct: 99, text: /the plan's week is 99% used \(stop at 99%\)/ },
  ]) {
    let asked = 0, paid = 0;
    const api = async () => { asked++; const why = fuse({ spent: c.spent, run: 0, weekPct: c.weekPct }); if (why) throw Object.assign(new Error(`usage limit: ${why}`), { stop: true, allFailed: true }); paid++; return ANSWER; };
    const r = await scour({ ...base, api });
    assert.deepEqual([r.ok, r.stopped, paid, asked], [false, true, 0, 1], `${c.label}: red stop before paying`);
    assert.match(r.unavailable, c.text, `${c.label}: the cap text is passed on`);
  }
});

test("more than 30 pieces stops red with the pieces needed and the 30-piece limit", async () => {
  const diff = Array.from({ length: 35 }, (_, i) => `diff --git a/client/p${i}.js b/client/p${i}.js\n@@ -1 +1 @@\n-a\n+${"x".repeat(80)}\n`).join("");
  const needed = packUnits(unitsOf(diff, 100), 100).length;
  let paid = 0;
  const r = await scour({ pr: "8", headSha: "a".repeat(40), baseSha: "b", now: 0, model: "m", existingText: "", blastJson: null, diff, fileList: [],
    readFile: () => "", labels: [], sameCode: () => false, chunkChars: 100, sleep: async () => {}, api: async () => { paid++; return ANSWER; } });
  assert.ok(needed > 30, `fixture needs more than 30 pieces: ${needed}`);
  assert.equal(r.ok, false);
  assert.equal(r.stopped, true);
  assert.equal(paid, 0);
  assert.match(r.unavailable, new RegExp(`${needed} pieces`));
  assert.match(r.unavailable, /30-piece limit/);
});

test("CI gate step: takes the scripts from the base branch tip, not the PR's old base sha, so a PR opened before a gate change gets the chunk cache too (#925)", () => {
  const yml = fs.readFileSync(path.join(HERE, "..", ".github/workflows/tests.yml"), "utf8"), job = yml.slice(yml.indexOf("\n  blast-scour:"));
  const step = job.slice(job.indexOf("- id: gate\n"), job.indexOf("- id: codemap")), body = step.slice(step.indexOf("run: |\n") + 7).replace(/^ {10}/gm, "");
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "scour-gate-"));
  try {
    const repo = path.join(d, "repo"), bin = path.join(d, "bin"), ops = path.join(repo, "tools/operations"); fs.mkdirSync(ops, { recursive: true }); fs.mkdirSync(bin);
    const git = (...a) => { const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: repo, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
    const put = (v) => { for (const f of ["blast-scour.mjs", "blast-radius.mjs"]) fs.writeFileSync(path.join(ops, f), `// ${v}\nconsole.log("run=true");\n`); git("add", "-A"); git("commit", "-qm", v); return git("rev-parse", "HEAD"); };
    git("init", "-q", "-b", "main");
    const old = put("old"); put("tip"); git("update-ref", "refs/remotes/origin/main", "HEAD");
    git("checkout", "-q", "-b", "pr", old); put("pr copy");
    fs.writeFileSync(path.join(bin, "gh"), "#!/bin/sh\necho client/a.js\n", { mode: 0o755 });
    const run = (ref) => { const r = spawnSync("bash", ["-c", body], { cwd: repo, encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, RUNNER_TEMP: d, GITHUB_OUTPUT: path.join(d, "out"), BASE_SHA: old, BASE_REF: ref, REPO: "o/r", PR: "1" } });
      assert.equal(r.status, 0, r.stderr); return ["blast-scour.mjs", "blast-radius.mjs"].map(f => fs.readFileSync(path.join(d, "gate", f), "utf8").split("\n")[0]); };
    assert.deepEqual(run("main"), ["// tip", "// tip"], "the tip's scripts");
    assert.deepEqual(run("gone"), ["// old", "// old"], "no such branch: the base sha, never the PR's copy");
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  const save = job.slice(0, job.indexOf("uses: actions/cache/save")).split("- if: ").pop(), at = (x) => job.indexOf(x);
  assert.match(save, /^always\(\) /, "the cache is saved after a red scour too");
  assert.ok(at("- id: scour\n") < at("cache/save") && at("cache/save") < at("--check"), "saved after the scour, before the step that turns findings red");
});

test("later chunk failure keeps finished-chunk items, leaves scoured_sha empty/old; next run reads every chunk with no cache, only the failed one with a cache", async () => {
  const HEAD = "a".repeat(40), OLD = "d".repeat(40);
  const diff = "diff --git a/client/a.css b/client/a.css\n@@ -1 +1 @@\n-a\n+b\n" + "diff --git a/client/b.css b/client/b.css\n@@ -1 +1 @@\n-c\n+d\n";
  const files = { "client/x.js": "// head\nconst inner = r - 4;\n" };
  const item = { file: "client/x.js", anchor: "inner", kind: "layout-math", cause: "--r 16->20", cause_file: "client/a.css", hits: [{ line: 2, snippet: "const inner = r - 4;", why: "assumes old radius" }] };
  const base = { pr: "6", headSha: HEAD, baseSha: "c".repeat(40), now: Date.parse("2026-12-21T00:00:00Z"), model: "m", existingText: "", blastJson: null, diff, fileList: ["client/x.js"], readFile: (p) => files[p] || "", labels: [], sameCode: () => false, chunkChars: 80, sleep: async () => {} };
  const chunkOf = (m) => (/diff --git a\/(\S+)/.exec(m[1].content) || [])[1];
  let calls = [];
  const apiFail = async (m) => { calls.push(chunkOf(m)); if (calls.length === 1) return { text: JSON.stringify({ need_files: [], items: [item] }), rung: "opencode-dsf", secs: 0.1 }; throw new Error("HTTP 503"); };
  const r1 = await scour({ ...base, api: apiFail });
  assert.equal(r1.ok, false);
  assert.equal(r1.unavailable.startsWith(UNAVAILABLE), true);
  assert.equal(r1.items.filter(i => i.source === "llm").length, 1, "finished chunk item is kept");
  const p1 = parseJsonl(r1.text);
  assert.equal(p1.items.length, 1, "text carries the finished chunk item");
  assert.equal(p1.items[0].status, "open");
  assert.equal(p1.meta.scoured_sha, "", "no ex.meta: scoured_sha stays empty (not head) so the next run does not skip unread chunks");
  assert.deepEqual(r1.chunkFail, { failed: 2, total: 2, finished: 1, items: 1 });
  assert.deepEqual(calls, ["client/a.css", "client/b.css", "client/b.css"], "chunk 1 once, chunk 2 retried once then failed");
  const oldText = JSON.stringify({ meta: "blast-scour", scoured_sha: OLD, base_sha: "c", ts: "t", model: "m", pr: "6" }) + "\n";
  calls = [];
  const rOld = await scour({ ...base, existingText: oldText, api: apiFail });
  assert.equal(parseJsonl(rOld.text).meta.scoured_sha, OLD, "existing scoured_sha kept on failure");
  const ov = JSON.stringify({ override: "scour-unavailable", head_sha: HEAD, ts: new Date(base.now - 60000).toISOString(), by: "orc" }) + "\n";
  calls = [];
  const rOv = await scour({ ...base, existingText: ov, labels: ["scour-ok-tony"], api: apiFail });
  assert.equal(rOv.ok, true);
  assert.equal(parseJsonl(rOv.text).meta.scoured_sha, "", "override accepted with no ex.meta: scoured_sha empty");
  assert.equal(rOv.items.filter(i => i.source === "llm").length, 1, "override-accepted path merges partial raw");
  calls = [];
  const apiOk = async (m) => { calls.push(chunkOf(m)); return { text: JSON.stringify({ need_files: [], items: calls.length === 1 ? [item] : [] }), rung: "opencode-dsf", secs: 0.1 }; };
  const r2 = await scour({ ...base, existingText: r1.text, api: apiOk });
  assert.equal(r2.ok, true);
  assert.deepEqual(calls, ["client/a.css", "client/b.css"], "no cacheDir: both chunks scoured again");
  assert.equal(r2.items.filter(i => i.source === "llm").length, 1);
  assert.equal(parseJsonl(r2.text).meta.scoured_sha, HEAD, "successful run records head sha");
  assert.equal(r2.itemsChanged, false, "same item already in existingText: no new item");
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "blast-scour-retry-"));
  try {
    calls = [];
    await scour({ ...base, cacheDir, api: apiFail });
    calls = [];
    const r3 = await scour({ ...base, cacheDir, api: async (m) => { calls.push(chunkOf(m)); return { text: ANSWER, rung: "opencode-dsf", secs: 0.1 }; } });
    assert.deepEqual(calls, ["client/b.css"], "a retry on the same head reads only the chunk that failed");
    assert.equal(r3.ok, true);
    assert.ok(r3.items.some(i => i.source === "llm" && i.anchor === "inner"), "the replayed chunk keeps its item");
  } finally { fs.rmSync(cacheDir, { recursive: true, force: true }); }
});

test("quietMs: counts from the push, never longer than the quiet time", () => {
  const now = Date.parse("2026-12-22T10:20:00Z"), q = (pushedAt, quietMin = "15") => quietMs({ pushedAt, quietMin, now }) / 6e4;
  assert.deepEqual([q("2026-12-22T10:10:00Z"), q("2026-12-22T10:00:00Z"), q(""), q("2027-01-01T00:00:00Z"), q("", undefined)], [5, 0, 15, 15, 15]);
  assert.equal(quietMs({ pushedAt: "", quietMin: "", now }), 0, "off by default (a hand run)");
});

test("a PR's life, whole script against a fake API: each piece of content is paid for once, and no unread code is skipped", async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "scour-life-")), repo = path.join(d, "repo"), seen = []; fs.mkdirSync(repo);
  let bad = "";   // the file whose call times out
  const server = createServer((q, s) => { let b = ""; q.on("data", c => (b += c)); q.on("end", () => {
    if (q.method === "GET") { s.statusCode = 404; s.end(); return; }   // the usage page: unreadable
    const t = JSON.parse(b).messages[1].content; seen.push(t);
    if (bad && t.includes(`diff --git a/${bad} `)) { s.statusCode = 504; s.end("timeout"); return; }
    const items = t.includes("diff --git a/client/f1.js ") ? [{ file: "tests/use.js", anchor: "use", kind: "assert", cause: "x", cause_file: "client/f1.js", hits: [{ line: 1, snippet: "assert(f1)", why: "w" }] }] : [];
    s.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ need_files: [], items }) }, finish_reason: "stop" }] }));
  }); });
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  const git = (...a) => { const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: repo, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  const commit = (files) => { for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); fs.writeFileSync(path.join(repo, f), t); } git("add", "-A"); git("commit", "-qm", "c"); };
  const onMain = (files) => { git("checkout", "-q", "main"); commit(files); git("checkout", "-q", "pr"); git("rebase", "-q", "main"); };
  const J = path.join(repo, ".blast/pr-7.jsonl"); let jsonl = "";
  const read = async (extra = {}) => {   // -> [exit code, the files of each paid call]
    seen.length = 0; const env = { ...process.env, OPENCODE_API_KEY: "k", SCOUR_BASE_URL: `http://127.0.0.1:${server.address().port}`, SCOUR_CACHE_DIR: path.join(d, "cache"), SCOUR_HEAVY: "off", SCOUR_CHUNK_CHARS: "8000" };
    for (const k of ["SCOUR_QUIET_MIN", "SCOUR_CACHES_JSON", "HEAD_SHA", "LABELS", "GITHUB_OUTPUT"]) delete env[k];
    const code = await new Promise(ok => spawn(process.execPath, [path.join(HERE, "../tools/operations/blast-scour.mjs"), "--repo", repo, "--pr", "7", "--base", "main"], { env: { ...env, ...extra }, stdio: "ignore" }).on("close", ok));
    if (fs.existsSync(J)) jsonl = fs.readFileSync(J, "utf8"); git("checkout", "-q", "."); git("clean", "-fdq");
    return [code, seen.map(t => [...t.matchAll(/^diff --git a\/(\S+) /gm)].map(m => m[1]).join("+"))];
  };
  const big = (n, top = "") => top + Array.from({ length: 120 }, (_, i) => `export const v${n}_${i} = "some text to fill the line ${i}";`).join("\n") + "\n";
  const mark = () => commit({ ".blast/pr-7.jsonl": jsonl.replaceAll('"status":"open","reason":""', '"status":"false-positive","reason":"ok"') });
  try {
    git("init", "-q", "-b", "main"); commit({ "tests/use.js": "assert(f1)\n", "client/z.js": "0\n", "client/a.css": ".old-card{}\n" }); git("checkout", "-q", "-b", "pr");
    commit(Object.fromEntries([1, 2, 3, 4, 5, 6].map(i => [`client/f${i}.js`, big(i)])));
    const all = [1, 2, 3, 4, 5, 6].map(i => `client/f${i}.js`);
    bad = "client/f6.js"; assert.deepEqual(await read(), [1, all], "A1 six pieces, the last one times out: red");
    assert.deepEqual(await read(), [1, ["client/f6.js"]], "A2 same head: only the unread piece");
    mark(); assert.deepEqual(await read(), [1, ["client/f6.js"]], "A3 the marks are committed");
    commit({ "docs/n.md": "hi\n" }); assert.equal((await read())[1].length, 1, "A4 a docs commit");
    bad = ""; assert.deepEqual((await read()).map(x => (Array.isArray(x) ? x.length : x)), [0, 1], "A5 the timeout is gone");
    commit({ "docs/n.md": "hi again\n" }); assert.deepEqual(await read(), [0, []], "a docs commit alone is free");
    onMain({ "client/z.js": "1\n" }); assert.deepEqual(await read(), [0, []], "B a clean rebase is free"); assert.match(jsonl, /"status":"false-positive"/, "and the mark holds");
    onMain({ "client/new.js": "1\n" }); assert.deepEqual(await read(), [0, []], "B2 main adds a file elsewhere: free");
    commit({ "client/f1.js": big(1, "// one line\n") }); assert.deepEqual(await read(), [0, ["client/f1.js+docs/n.md"]], "C one new line: one call (the docs edit rides along)"); assert.match(jsonl, /"status":"open"/, "and the marked finding of that file is open again");
    mark(); commit({ "client/a.css": ".new-card{}\n" }); assert.deepEqual(await read(), [0, ["client/a.css"]], "a rename");
    commit({ "tests/late.js": 'click(".old-card")\n' }); assert.deepEqual(await read(), [0, ["client/a.css+tests/late.js"]], "D1 a later commit uses the old name: the rename is read again");
    assert.match(seen[0], /still name something this diff removed[^]*tests\/late\.js: click\("\.old-card"\)/);
    onMain({ "tests/main.js": 'see(".old-card")\n' }); assert.deepEqual(await read(), [0, ["client/a.css"]], "D2 main gains a user of the old name: read again");
    assert.match(seen[0], /tests\/main\.js: see\("\.old-card"\)/);
    commit({ "client/z.js": "2\n" }); assert.deepEqual(await read(), [0, ["client/z.js"]], "F a late edit to one old line pays for that piece only");
    commit({ "client/g.js": "1\n" });
    const caches = (c) => JSON.stringify({ actions_caches: [{ key: `blast-scour-v2-7-1-1-c${c}`, created_at: new Date().toISOString() }] });
    assert.deepEqual(await read({ SCOUR_CACHES_JSON: caches(100 * CAP_PR) }), [1, []], "E over the cap: red, nothing paid");
    assert.deepEqual(await read({ SCOUR_CACHES_JSON: "unreadable" }), [1, []], "E no counter at all: red, nothing paid");
  } finally { server.close(); fs.rmSync(d, { recursive: true, force: true }); }
});

test("review cost: every run, green or red, ends with what it, its PR and all PRs did cost, in the log and in the step summary", async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "scour-cost-")), repo = path.join(d, "repo"), summary = path.join(d, "summary.md"); fs.mkdirSync(repo);
  let calls = 0;
  const usage = { ["prompt_" + "tokens"]: 1e6, ["completion_" + "tokens"]: 1e6 };   // one call: a million in, a million out
  const server = createServer((q, s) => { q.resume(); q.on("end", () => {
    if (q.method === "GET") { s.statusCode = 404; s.end(); return; }
    calls++;
    s.end(JSON.stringify({ choices: [{ message: { content: ANSWER }, finish_reason: "stop" }], usage }));
  }); });
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  const git = (...a) => { const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: repo, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); };
  const commit = (f, t) => { fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); fs.writeFileSync(path.join(repo, f), t); git("add", "-A"); git("commit", "-qm", "c"); };
  const now = Date.parse("2026-12-19T12:00:00Z");   // a Saturday: no peak price, so the sums below are literal
  const saved = (...list) => JSON.stringify({ actions_caches: list.map(([pr, cents]) => ({ key: `blast-scour-v2-${pr}-1-1-c${cents}`, created_at: new Date(now - 6e4).toISOString() })) });
  const run = async (caches) => {   // -> [exit code, the cost lines of the log, the step summary]
    const env = { ...process.env, OPENCODE_API_KEY: "k", SCOUR_BASE_URL: `http://127.0.0.1:${server.address().port}`, SCOUR_CACHE_DIR: path.join(d, "cache"), SCOUR_HEAVY: "off", SCOUR_CACHES_JSON: caches, GITHUB_STEP_SUMMARY: summary };
    for (const k of ["SCOUR_QUIET_MIN", "HEAD_SHA", "LABELS", "GITHUB_OUTPUT"]) delete env[k];
    fs.rmSync(summary, { force: true });
    const clock = `data:text/javascript,Date.now=()=>${now}`; let err = "";
    const code = await new Promise(ok => { const c = spawn(process.execPath, ["--import", clock, path.join(HERE, "../tools/operations/blast-scour.mjs"), "--repo", repo, "--pr", "7", "--base", "main"], { env, stdio: ["ignore", "ignore", "pipe"] }); c.stderr.on("data", x => (err += x)); c.on("close", ok); });
    return [code, err.split("\n").filter(l => l.startsWith("review cost: ")), fs.existsSync(summary) ? fs.readFileSync(summary, "utf8") : ""];
  };
  const tail = "; limits $3.00 and $15.00; price per million tokens $0.15 in, $0.003 cached, $0.6 out";
  const line = (s) => "review cost: " + s + tail;
  try {
    git("init", "-q", "-b", "main"); commit("client/z.js", "0\n"); git("checkout", "-q", "-b", "pr"); commit("client/a.js", "export const a = 1;\n");
    let want = line("this run $0.75, this PR $0.95 in 24 h, all PRs $1.25 in 24 h");
    assert.deepEqual(await run(saved([7, 20], [8, 30])), [0, [want], want + "\n"], "20 cents saved for this PR, 30 for another, one call");
    want = line("this run $0.00, this PR $0.00 in 24 h, all PRs $0.00 in 24 h");
    assert.deepEqual(await run(saved()), [0, [want], want + "\n"], "all read, nothing saved: a zero is a zero");
    want = line("this run $0.00, 24 h sum unknown");
    assert.deepEqual(await run("unreadable"), [0, [want], want + "\n"], "no counter: unknown, never 0");
    commit("client/b.js", "export const b = 2;\n");
    want = line("this run $0.00, this PR $3.00 in 24 h, all PRs $3.00 in 24 h");
    assert.deepEqual(await run(saved([7, 300])), [1, [want], want + "\n"], "a red run shows the line");
    assert.equal(calls, 1);
  } finally { server.close(); fs.rmSync(d, { recursive: true, force: true }); }
});

test("a piece that failed two paid calls is not sent again until it changes", async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "blast-scour-dead-")); let calls = 0, clock = 0;
  const go = (t, ms) => scour({ pr: "5", headSha: "a", baseSha: "b", now: 0, model: "m", existingText: "", blastJson: null, diff: `diff --git a/client/a.js b/client/a.js\n@@ -1 +1 @@\n-a\n+${t}\n`, fileList: [], readFile: () => "", sleep: async () => {}, cacheDir, clock: () => clock,
    api: async () => { calls++; clock += ms; throw Object.assign(new Error("HTTP 504"), { allFailed: true }); } });
  try {
    for (let i = 0; i < 4; i++) await go("b", 100);
    assert.equal(calls, 4, "a refused call is free, so it never counts");
    for (let i = 0; i < 5; i++) assert.equal((await go("b", 600000)).ok, false);
    assert.equal(calls, 6, "two paid timeouts, then silence (still red)");
    await go("c", 600000); assert.equal(calls, 7, "new content is sent");
  } finally { fs.rmSync(cacheDir, { recursive: true, force: true }); }
});

test("CI wiring: the paid read waits for every other job, and a label re-run can save its result", () => {
  const yml = fs.readFileSync(path.join(HERE, "..", ".github/workflows/tests.yml"), "utf8"), job = yml.slice(yml.indexOf("\n  blast-scour:"), yml.indexOf("\n  figure-relative:"));
  const list = (t) => /^    needs: \[(.*)\]/m.exec(t)[1].split(", ").sort();
  assert.deepEqual(list(job), list(yml.slice(yml.indexOf("\n  all:"))).filter(n => n !== "blast-scour" && n !== "live-ok"), "every gating job except the hand-set label");
  assert.match(job, /key: blast-scour-v2-\$\{\{ github\.event\.pull_request\.number \}\}-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}-c\$\{\{ steps\.spent\.outputs\.cents \}\}/, "the saved name is the spend counter spentToday reads");
  const jq = /STATE="\$\(jq -r '([^]*?)' <<</.exec(job)[1], state = (status, conclusion) => spawnSync("jq", ["-r", jq], { input: JSON.stringify({ workflow_runs: [{ id: 1, name: "secret-scan", status, conclusion }, { id: 2, name: "tests", status: "in_progress", conclusion: null }] }), encoding: "utf8" }).stdout.trim();
  assert.deepEqual([state("completed", "success"), state("completed", "cancelled"), state("completed", "timed_out"), state("completed", "failure"), state("in_progress", null)], ["green", "red", "red", "red", "wait"]);
});

test("the script's own --self-test still passes", () => {
  const r = spawnSync(process.execPath, [path.join(HERE, "../tools/operations/blast-scour.mjs"), "--self-test"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
});

const RENAME_DIFF = (o, n) => `diff --git a/${o} b/${n}\nsimilarity index 80%\nrename from ${o}\nrename to ${n}\n@@ -1,2 +1,3 @@\n keep\n-old\n+new code line\n keep2\n`, baseCtx = (diff, fileList, readFile, extra = {}) => ({ pr: "1", headSha: "a".repeat(40), baseSha: "b", now: 0, model: "m", existingText: "", blastJson: null, diff, fileList, readFile, labels: [], sameCode: () => false, sleep: async () => {}, ...extra });
test("AC1 units: rename uses new path, falls back to old for code->docs; spaces and quoted paths work or fail red", () => {
  const rn = (o, n) => `diff --git a/${o} b/${n}\nrename from ${o}\nrename to ${n}\n@@ -1 +1 @@\n-a\n+b\n`;
  assert.deepEqual([unitsOf(rn("docs/old.md", "client/new.js"))[0].file, unitsOf(rn("client/old.js", "docs/new.md"))[0].file, unitsOf(rn("client/old.js", "client/new.js"))[0].file], ["client/new.js", "client/old.js", "client/new.js"]);
  assert.deepEqual([unitsOf("diff --git a/client/deleted.js b/client/deleted.js\ndeleted file mode 100644\n--- a/client/deleted.js\n+++ /dev/null\n@@ -1 +0,0 @@\n-old\n")[0].file, unitsOf(newFileDiff("client/added.js", ["x"]))[0].file], ["client/deleted.js", "client/added.js"]);
  assert.equal(unitsOf("diff --git a/docs/old note.md b/client/new note.js\nrename from docs/old note.md\nrename to client/new note.js\n@@ -1 +1 @@\n-a\n+b\n")[0].file, "client/new note.js");
  const qo = 'diff --git "a/client/wei\'rd-\\303\\251.js" "b/docs/notes.md"\nrename from "client/wei\'rd-\\303\\251.js"\nrename to "docs/notes.md"\n@@ -1 +1 @@\n-a\n+b\n', qn = 'diff --git "a/docs/old.md" "b/client/wei\'rd-\\303\\251.js"\nrename from "docs/old.md"\nrename to "client/wei\'rd-\\303\\251.js"\n@@ -1 +1 @@\n-a\n+b\n';
  assert.deepEqual([unitsOf(qo)[0].file, unitsOf(qn)[0].file], ["client/wei'rd-é.js", "client/wei'rd-é.js"]);
  assert.throws(() => unitsOf('diff --git "a/docs/old.md b/client/new.js\n@@ -1 +1 @@\n-a\n+b\n'), /unreadable diff header: diff --git "a\/docs\/old\.md b\/client\/new\.js/);
});
test("AC2 empty stop or error text stays red with a fallback text", async () => {
  const diff = newFileDiff("client/empty.js", ["export const EMPTY = 1;"]), base = baseCtx(diff, ["client/empty.js"], () => "export const EMPTY = 1;\n");
  const stop = await scour({ ...base, api: async () => { throw Object.assign(new Error(""), { stop: true, allFailed: true }); } });
  assert.deepEqual([stop.ok, stop.stopped, /^STOPPED, .+/.test(stop.unavailable)], [false, true, true], "empty stop is red with fallback");
  const normal = await scour({ ...base, api: async () => { throw new Error(""); } });
  assert.deepEqual([normal.ok, /failed: unknown error/.test(normal.unavailable)], [false, true], "empty normal error is red with fallback");
});
test("AC3 broken unit-store entries (null, string, item without hits) are unread and re-sent, never crash", async () => {
  for (const [label, make] of [["null", k => JSON.stringify({ key: k, items: [null] })], ["string", k => JSON.stringify({ key: k, items: ["x"] })], ["no hits", k => JSON.stringify({ key: k, items: [{ file: "client/store.js", anchor: "x", kind: "assert", cause: "c" }] })]]) {
    const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "blast-scour-store-"));
    try {
      const diff = newFileDiff("client/store.js", ["export const STORE = 1;"]), base = baseCtx(diff, ["client/store.js"], () => "export const STORE = 1;\n", { cacheDir }); let calls = 0; const api = async () => { calls++; return { text: ANSWER, rung: "fake", secs: 0.1 }; };
      assert.equal((await scour({ ...base, api })).ok, true, label + " first run ok");
      const f = path.join(cacheDir, fs.readdirSync(cacheDir).find(x => x.endsWith(".json"))); fs.writeFileSync(f, make(JSON.parse(fs.readFileSync(f, "utf8")).key)); calls = 0;
      const second = await scour({ ...base, api }); assert.deepEqual([second.ok, calls], [true, 1], label + " counts as not read and is sent again");
    } finally { fs.rmSync(cacheDir, { recursive: true, force: true }); }
  }
});
test("AC4 error text with env key or Bearer/sk token is scrubbed in unavailable, logs and direct API calls", async () => {
  const stamp = String(process.pid) + String(Date.now()), envKey = ["env", "key", stamp].join("-"), bearerKey = ["sk", "fake", stamp].join("-"), old = process.env.OPENCODE_API_KEY; process.env.OPENCODE_API_KEY = envKey;
  try {
    const diff = newFileDiff("client/leak.js", ["export const LEAK = 1;"]), logs = [];
    const r = await scour({ ...baseCtx(diff, ["client/leak.js"], () => "export const LEAK = 1;\n"), log: s => logs.push(s), api: async () => { throw new Error(`boom ${envKey} Authorization: Bearer ${bearerKey}`); } });
    const all = r.unavailable + "\n" + logs.join("\n"); assert.deepEqual([r.ok, all.includes(envKey), all.includes(bearerKey)], [false, false, false], "scour unavailable and logs are scrubbed");
    const msg = async fn => { try { await fn(); return ""; } catch (e) { return String(e && e.message || e); } };
    const oc = await msg(() => callOpenCode([], { key: bearerKey, model: "m", baseUrl: "https://opencode.ai/x", fetchFn: async () => { throw new Error(`echo Bearer ${bearerKey}`); } }));
    const an = await msg(() => callAnthropic([{ role: "user", content: "x" }], { key: bearerKey, fetchFn: async () => { throw new Error(`echo ${bearerKey}`); } }));
    const text = await msg(() => callOpenCode([], { key: bearerKey, model: "m", baseUrl: "https://opencode.ai/x", fetchFn: async () => ({ ok: true, status: 200, text: async () => { throw new Error(`echo ${bearerKey}`); } }) }));
    assert.equal([oc, an, text].some(s => s.includes(bearerKey)), false, "direct API fetch/text errors are scrubbed");
  } finally { if (old === undefined) delete process.env.OPENCODE_API_KEY; else process.env.OPENCODE_API_KEY = old; }
});
test("moved-file findings persist between run 1 and run 2 (docs->code, code->docs, code->code; old or new cause_file)", async () => {
  for (const { label, oldP, newP, causeFile } of [{ label: "docs -> code", oldP: "docs/old.md", newP: "client/new.js", causeFile: "docs/old.md" }, { label: "code -> docs", oldP: "client/old.js", newP: "docs/new.md", causeFile: "docs/new.md" }, { label: "code -> code", oldP: "client/old.js", newP: "client/new.js", causeFile: "client/old.js" }]) {
    const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "blast-scour-move-"));
    try {
      const diff = RENAME_DIFF(oldP, newP), files = { "tests/use.js": "assert(f1)\n", [newP]: "new code line\n" };
      const base = baseCtx(diff, ["tests/use.js", newP], p => files[p] || "", { cacheDir }), item = { file: "tests/use.js", anchor: "moved-cause", kind: "assert", cause: "moved file", cause_file: causeFile, hits: [{ line: 1, snippet: "assert(f1)", why: "depends on moved code" }] };
      let calls1 = 0, calls2 = 0;
      const r1 = await scour({ ...base, api: async () => { calls1++; return { text: JSON.stringify({ need_files: [], items: [item] }), rung: "fake", secs: 0.1 }; } });
      const f1 = r1.items.find(i => i.anchor === item.anchor); assert.deepEqual([r1.ok, calls1, f1 && f1.cause_files], [true, 1, [causeFile]], label + " run 1 sends and keeps old/new cause_file");
      const r2 = await scour({ ...base, api: async () => { calls2++; return { text: ANSWER, rung: "fake", secs: 0.1 }; } });
      const f2 = r2.items.find(i => i.anchor === item.anchor); assert.deepEqual([r2.ok, calls2, f2 && f2.cause_files], [true, 0, [causeFile]], label + " run 2 replays the finding from the store");
    } finally { fs.rmSync(cacheDir, { recursive: true, force: true }); }
  }
});
test("pack store: an item whose cause_file fits no unit of the pack is saved with every unit", async () => {
  const mod = await import("../tools/operations/blast-scour.mjs"); assert.equal(typeof mod.storeItemsForUnit, "function", "store helper exists");
  const pack = [{ file: "client/a.js", oldFile: "client/old-a.js", newFile: "client/a.js" }, { file: "client/b.js", oldFile: "client/b.js", newFile: "client/new-b.js" }], items = [{ anchor: "hits-a", cause_file: "client/a.js" }, { anchor: "hits-old-a", cause_file: "client/old-a.js" }, { anchor: "hits-new-b", cause_file: "client/new-b.js" }, { anchor: "orphan", cause_file: "client/no-unit.js" }, { anchor: "no-cause" }];
  assert.deepEqual([mod.storeItemsForUnit(pack[0], pack, items).map(i => i.anchor), mod.storeItemsForUnit(pack[1], pack, items).map(i => i.anchor)], [["hits-a", "hits-old-a", "orphan", "no-cause"], ["hits-new-b", "orphan", "no-cause"]]);
});

test("scrubError: sk- only at a token start; Bearer needs a token of 8+ chars", () => {
  for (const text of ["tests/task-list.mjs", "disk-full", "risk-score", "tests/task-list.mjs disk-full risk-score"]) {
    assert.equal(scrubError(text), text, "normal words stay: " + text);
  }
  const madeUpKey = ["sk", "made", String(process.pid), "0123456789"].join("-");
  for (const pre of [" ", "=", ":", '"', "/"]) {
    const got = scrubError(pre + madeUpKey);
    assert.equal(got, pre + "sk-***", `key after ${JSON.stringify(pre)} is cut`);
  }
  for (const text of ["the bearer of this", "Bearer short", "Bearer 1234567"]) {
    assert.equal(scrubError(text), text, "non-auth or short token stays: " + text);
  }
  assert.equal(scrubError("Authorization: Bearer abcdefgh1234"), "Authorization: Bearer ***");
  assert.equal(scrubError("Bearer exactly8"), "Bearer ***");
});

test("moved code->docs unit reads the new path, filters grep users at the new path, and keeps its key across a commit", async () => {
  const oldP = "client/old.js", newP = "docs/new.md", head = "export const keptName = 2;\nkeep\n";
  const diff = `diff --git a/${oldP} b/${newP}\nsimilarity index 80%\nrename from ${oldP}\nrename to ${newP}\n@@ -1,2 +1,2 @@\n-export const keptName = 1;\n+export const keptName = 2;\n keep\n`;
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "blast-scour-d2-"));
  try {
    const base = baseCtx(diff, ["tests/use.js", newP], p => p === newP ? head : p === "tests/use.js" ? "assert(f1)\n" : "", { cacheDir });
    const words = [];
    const r1 = await scour({ ...base, grep: w => { words.push(...w); return [{ file: newP, text: "old.js" }]; }, api: async () => ({ text: ANSWER, rung: "fake", secs: 0.1 }) });
    assert.deepEqual([r1.ok, [...new Set(words)].sort()], [true, ["old.js"]], "readFile uses newFile; keptName is not treated as gone");
    let calls2 = 0;
    const r2 = await scour({ ...base, grep: () => [], api: async () => { calls2++; return { text: ANSWER, rung: "fake", secs: 0.1 }; } });
    assert.deepEqual([r2.ok, calls2], [true, 0], "own newPath line is not a user, so run 2 replays from the store");
    const diff2 = diff + newFileDiff("client/third.js", ["export const third = 1;"]), prompts = [];
    const r3 = await scour({ ...baseCtx(diff2, ["tests/use.js", newP, "client/third.js"], base.readFile, { cacheDir }), grep: () => [], api: async m => { prompts.push(JSON.stringify(m)); return { text: ANSWER, rung: "fake", secs: 0.1 }; } });
    assert.deepEqual([r3.ok, prompts.length, prompts[0].includes("third.js"), prompts[0].includes("keptName")], [true, 1, true, false], "only the new commit's new file is paid for");
  } finally { fs.rmSync(cacheDir, { recursive: true, force: true }); }
});

test("unit store item with hits [] counts unread and is sent again", async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "blast-scour-empty-hits-"));
  try {
    const diff = newFileDiff("client/store.js", ["export const STORE = 1;"]), base = baseCtx(diff, ["client/store.js"], () => "export const STORE = 1;\n", { cacheDir });
    let calls = 0;
    const api = async () => { calls++; return { text: ANSWER, rung: "fake", secs: 0.1 }; };
    assert.equal((await scour({ ...base, api })).ok, true);
    const f = path.join(cacheDir, fs.readdirSync(cacheDir).find(x => x.endsWith(".json")));
    const key = JSON.parse(fs.readFileSync(f, "utf8")).key;
    fs.writeFileSync(f, JSON.stringify({ key, items: [{ file: "client/store.js", anchor: "x", kind: "assert", cause: "c", hits: [] }] }));
    calls = 0; const logs = [];
    const r2 = await scour({ ...base, api, log: s => logs.push(s) });
    assert.deepEqual([r2.ok, calls, logs.some(s => /unit store entry unreadable/.test(s))], [true, 1, true], "hits: [] is not a valid saved item");
  } finally { fs.rmSync(cacheDir, { recursive: true, force: true }); }
});

test("CLI gather() and findings-file error lines scrub keys", () => {
  const secret = "evsave" + String(process.pid) + Date.now(), script = path.join(HERE, "../tools/operations/blast-scour.mjs");
  const env = { ...process.env, OPENCODE_API_KEY: secret }; delete env.SCOUR_CACHES_JSON; delete env.SCOUR_QUIET_MIN;
  const g = spawnSync(process.execPath, [script, "--pr", "901", "--repo", path.join(HERE, ".."), "--base", secret, "--dry"], { encoding: "utf8", env });
  assert.deepEqual([g.status, (g.stderr + g.stdout).includes(secret), /blast-scour: no base ref/.test(g.stderr)], [1, false, true], "gather error scrubbed");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "blast-scour-save-"));
  try {
    const git = (...a) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: tmp, encoding: "utf8" });
    assert.equal(git("init", "-q", "-b", "main").status, 0);
    fs.writeFileSync(path.join(tmp, "a.js"), "export const a = 1;\n");
    assert.equal(git("add", "-A").status, 0); assert.equal(git("commit", "-qm", "c").status, 0);
    const head = git("rev-parse", "HEAD").stdout.trim(), cacheFile = path.join(tmp, "cache-" + secret); fs.writeFileSync(cacheFile, "x");
    const r = spawnSync(process.execPath, [script, "--pr", "902", "--repo", tmp, "--base", head, "--head", head], { encoding: "utf8", env: { ...env, SCOUR_CACHE_DIR: cacheFile } });
    assert.deepEqual([r.status, (r.stderr + r.stdout).includes(secret), /findings not kept/.test(r.stderr)], [0, false, true], "findings-file error scrubbed");
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test("bad reply shape log scrubs secrets in the error and reply snippet", async () => {
  const secret = ["sk", "leak", String(process.pid) + Date.now()].join("-"), logs = [];
  const bad = JSON.stringify({ need_files: [], items: [{ file: "x", anchor: "a", kind: "bogus", cause: "c", hits: [], secret }] });
  await assert.rejects(scourChunk({ chunk: "diff --git a/client/a.js b/client/a.js\n", fileList: ["client/a.js"], known: [], diffFiles: ["client/a.js"], readFile: () => "", api: async () => ({ text: bad, rung: "fake", secs: 0.1 }), log: s => logs.push(s), sleep: async () => {} }), /an item does not match the schema/);
  assert.deepEqual([logs.some(l => l.includes(secret)), logs.some(l => /bad reply shape/.test(l))], [false, true]);
});

test("unitsOf decodes quoted paths by code point, preserving non-BMP letters", () => {
  const hi = "\u{1d400}", r = `client/wei"rd-${hi}`;
  const diff = `diff --git "a/x" "b/x"\nrename from "client/wei\\"rd-${hi}-old.js"\nrename to "client/wei\\"rd-${hi}-new.js"\n@@ -1 +1 @@\n-a\n+b\n`;
  const u = unitsOf(diff)[0];
  assert.deepEqual([u.oldFile, u.newFile], [`${r}-old.js`, `${r}-new.js`]);
});

const keyFor = (diff, file, users = []) => {
  const u = unitsOf(diff, 8000, b => summarizeBanks(b)).find(x => [x.file, x.oldFile, x.newFile].includes(file));
  assert.ok(u, `unit ${file}`);
  return { unit: u, key: unitKey({ unit: u, users, model: "m", effort: "high" }) };
};
const bd = (f, v = 2, idx = "1111111..2222222", at = "-10,7 +10,7") => `diff --git a/${f} b/${f}\nindex ${idx} 100644\n--- a/${f}\n+++ b/${f}\n@@ ${at} @@\n   {\n     "code": "q1",\n-    "answer": 1,\n+    "answer": ${v},\n     "hint": "same"\n   }\n`;
test("AC1/AC2/AC3 content keys: raw empty-body changes differ, rebase lines/index stay, attack text cannot spoof", () => {
  const P = "server/data/problems.json", B = "server/data/banks/BANK_X.json";
  assert.equal(summarizeBanks(bd(P, 2)), summarizeBanks(bd(P, 3)), "same bank summary");
  assert.equal(keyFor(bd(P, 2), P).unit.body, "", "bank model view has an empty body");
  assert.equal(keyFor(bd(P, 2), P).key, keyFor(bd(P, 2, "aaaaaaa..bbbbbbb", "-90,8 +91,9"), P).key, "AC2 bank index/@@");
  assert.notEqual(keyFor(bd(P, 2), P).key, keyFor(bd(P, 3), P).key, "AC1 problems answer differs");
  assert.notEqual(keyFor(bd(B, 2), B).key, keyFor(bd(B, 3), B).key, "AC1 bank answer differs");
  const bin = (a, b) => `diff --git a/client/blob.bin b/client/blob.bin\nindex ${a}..${b} 100644\nBinary files a/client/blob.bin and b/client/blob.bin differ\n`;
  assert.notEqual(keyFor(bin("1111111", "2222222"), "client/blob.bin").key, keyFor(bin("1111111", "3333333"), "client/blob.bin").key, "AC3 binary content");
  assert.equal(keyFor(bin("1111111", "2222222"), "client/blob.bin").key, keyFor(bin("aaaaaaa", "2222222"), "client/blob.bin").key, "AC2/AC3 binary base-only");
  const mode = m => `diff --git a/tools/run.sh b/tools/run.sh\nold mode 100644\nnew mode ${m}\n`;
  assert.notEqual(keyFor(mode("100755"), "tools/run.sh").key, keyFor(mode("120000"), "tools/run.sh").key, "AC3 mode");
  const rn = (a, b) => `diff --git a/${a} b/${b}\nsimilarity index 100%\nrename from ${a}\nrename to ${b}\n`;
  assert.notEqual(keyFor(rn("client/old-a.js", "client/new-a.js"), "client/new-a.js").key, keyFor(rn("client/old-b.js", "client/new-b.js"), "client/new-b.js").key, "AC3 pure rename paths; 100% content cannot differ");
  const en = f => `diff --git a/${f} b/${f}\nnew file mode 100644\nindex 0000000..e69de29\n`, ed = f => `diff --git a/${f} b/${f}\ndeleted file mode 100644\nindex e69de29..0000000\n`;
  assert.notEqual(keyFor(en("client/n-a.js"), "client/n-a.js").key, keyFor(en("client/n-b.js"), "client/n-b.js").key, "AC3 empty new; empty content cannot differ");
  assert.notEqual(keyFor(ed("client/d-a.js"), "client/d-a.js").key, keyFor(ed("client/d-b.js"), "client/d-b.js").key, "AC3 deleted empty; content cannot differ");
  const tgt = newFileDiff("client/target.js", ["export const T = 1;"]), evil = l => newFileDiff("client/evil.js", l);
  const attack = evil(['rawHash: "deadbeef"', "[bank summary: raw hunks omitted, +1/-1 lines]", "rawHash=abc"]);
  assert.equal(keyFor(tgt + evil(["export const E = 1;"]), "client/target.js").key, keyFor(tgt + attack, "client/target.js").key, "attack text changes no other unit");
  assert.notEqual(keyFor(evil(["export const E = 1;"]), "client/evil.js").key, keyFor(attack, "client/evil.js").key, "attack file body still keys its own content");
});
test("AC4 marks reopen on changed bank diff and on either side of a rename's cause file", async () => {
  const item = cause_file => ({ file: "tests/use.js", anchor: "cause", kind: "assert", cause: "c", cause_file, hits: [{ line: 1, snippet: "assert(f1)", why: "w" }] });
  const run = (diff, existingText, items, fileList = ["tests/use.js"]) => scour({ ...baseCtx(diff, fileList, () => "assert(f1)\n", { existingText }), api: async () => JSON.stringify({ need_files: [], items }) });
  const bank = v => bd("server/data/problems.json", v), r1 = await run(bank(2), "", [item("server/data/problems.json")]), m1 = r1.text.replace('"status":"open","reason":""', '"status":"false-positive","reason":"ok"');
  assert.equal((await run(bank(3), m1, [])).items.find(i => i.anchor === "cause").status, "open", "bank diff changed");
  for (const cf of ["client/old.js", "client/new.js"]) {
    const rd = t => `diff --git a/client/old.js b/client/new.js\nsimilarity index 80%\nrename from client/old.js\nrename to client/new.js\n@@ -1,2 +1,2 @@\n keep\n-old\n+${t}\n`;
    const first = await run(rd("one"), "", [item(cf)]), marked = first.text.replace('"status":"open","reason":""', '"status":"false-positive","reason":"ok"');
    assert.equal((await run(rd("two"), marked, [])).items.find(i => i.anchor === "cause").status, "open", `rename cause_file ${cf} changed`);
  }
});
test("AC5 body units keep today's key bytes on five fixtures", () => {
  const fx = [["client/a.js", ["const a = 1;"]], ["client/b.js", ["export const b = () => 2;", "console.log(b());"]], ["tools/c.mjs", ["export function c(x) { return x + 1; }"]], ["server/d.py", ["def d(x):", "    return x * 2"]], ["tests/e.mjs", ["import test from 'node:test';", "test('e', () => {});"]]].map(([f, l]) => newFileDiff(f, l));
  assert.deepEqual(fx.map(d => keyFor(d, unitsOf(d)[0].file).key), ["55f30ad4ac625b6ca7b19f887849588a64331f77", "035c7cc037f8bef6fbce40ef6bcb5a7727a3fa60", "9aa776f04568951c98daf89575f91f48083f0b8b", "e9c24141d2aeb0045128cc222ad29c61d50ec92e", "aae92e43eb942970d5750f0e3bfd21d215b075a4"]);
});
test("mode change with body: head mode lines key the unit; mode-looking text in the body does not", () => {
  const plain = `diff --git a/client/mode.js b/client/mode.js\nindex 1111111..2222222 100644\n--- a/client/mode.js\n+++ b/client/mode.js\n@@ -1 +1 @@\n-export const m = 1;\n+export const m = 2;\n`;
  const withMode = `diff --git a/client/mode.js b/client/mode.js\nold mode 100644\nnew mode 100755\nindex 1111111..2222222 100644\n--- a/client/mode.js\n+++ b/client/mode.js\n@@ -1 +1 @@\n-export const m = 1;\n+export const m = 2;\n`;
  const inText = `diff --git a/client/mode.js b/client/mode.js\nindex 1111111..2222222 100644\n--- a/client/mode.js\n+++ b/client/mode.js\n@@ -1 +1,3 @@\n-export const m = 1;\n+export const m = 2;\n+old mode 100644\n+new mode 100755\n`;
  assert.notEqual(keyFor(plain, "client/mode.js").key, keyFor(withMode, "client/mode.js").key, "mode change plus body = another key");
  assert.equal(keyFor(inText, "client/mode.js").key, "ffd6e62764ebb048695502af935407575af50f5c", "mode text in body adds nothing to the key form");
});
test("shownBlock at scour(): the bank API prompt is the summary with no raw bank line", async () => {
  const diff = `diff --git a/server/data/problems.json b/server/data/problems.json\nindex 1111111..2222222 100644\n--- a/server/data/problems.json\n+++ b/server/data/problems.json\n@@ -1 +1 @@\n-    "hint": "RAW_BANK_SECRET_1",\n+    "hint": "RAW_BANK_SECRET_2",\n`, seen = [];
  const r = await scour({ ...baseCtx(diff, ["server/data/problems.json"], () => ""), api: async m => { seen.push(JSON.stringify(m)); return JSON.stringify({ need_files: [], items: [] }); } });
  assert.equal(r.ok, true); assert.equal(seen.length, 1); assert.match(seen[0], /\[bank summary:/); assert.equal(seen[0].includes("RAW_BANK_SECRET"), false);
});
test("rawHash in causeHashes: a stored false-positive bank mark opens when only the hidden answer changes", async () => {
  const item = { file: "tests/use.js", anchor: "cause", kind: "assert", cause: "c", cause_file: "server/data/problems.json", hits: [{ line: 1, snippet: "assert(f1)", why: "w" }] };
  const run = (diff, existingText, items) => scour({ ...baseCtx(diff, ["tests/use.js"], () => "assert(f1)\n", { existingText }), api: async () => JSON.stringify({ need_files: [], items }) });
  const r1 = await run(bd("server/data/problems.json", 2), "", [item]), marked = r1.text.replace('"status":"open","reason":""', '"status":"false-positive","reason":"ok"');
  assert.match(marked, /"cause_hash":"[0-9a-f]{12}"/);
  assert.equal((await run(bd("server/data/problems.json", 3), marked, [])).items.find(i => i.anchor === "cause").status, "open");
});

test("a note's own file does not reopen it (the fix); another cause file still does", () => {
  const own = "tests/a.pw.mjs", other = "client/a.css";
  const note = (cause_files, cause_hash) => ({ id: "n", file: own, anchor: "t", kind: "assert", source: "llm", cause_files, cause_hash, status: "remedied", reason: "fixed", hits: [] });
  const after = (it, hashes) => { const r = mergeItems({ existing: [it], seeds: [], llm: [], causeHash: (f) => hashes[f] || "" }).items[0]; return [r.status, r.cause_hash]; };
  assert.deepEqual(after(note([own], "a1"), { [own]: "a2" }), ["remedied", "a1"], "own file only, then the fix: stays, and an old stored hash needs no migration");
  assert.deepEqual(after(note([own, other], "b1"), { [own]: "a2", [other]: "b1" }), ["remedied", "b1"], "own + other, only the own file changed: stays");
  assert.deepEqual(after(note([own, other], "b1"), { [own]: "a2", [other]: "b2" }), ["open", "b2"], "own + other, the other changed: open");
  assert.deepEqual(after(note([other], "b1"), { [other]: "b2" }), ["open", "b2"], "other cause file changed: open");
});

test("CI scour step: a branch that merged the base branch is read for its own files only (stored base.sha is old)", () => {
  const yml = fs.readFileSync(path.join(HERE, "..", ".github/workflows/tests.yml"), "utf8"), job = yml.slice(yml.indexOf("\n  blast-scour:"));
  const step = job.slice(job.indexOf("- id: scour\n"), job.indexOf("- id: spent")), body = step.slice(step.indexOf("run: |\n") + 7).replace(/^ {10}/gm, "");
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "scour-base-"));
  try {
    const repo = path.join(d, "repo"), bin = path.join(d, "bin"), gate = path.join(d, "gate"); for (const x of [repo, bin, gate]) fs.mkdirSync(x);
    for (const f of ["blast-scour.mjs", "blast-radius.mjs"]) fs.copyFileSync(path.join(HERE, "../tools/operations", f), path.join(gate, f));
    fs.writeFileSync(path.join(bin, "gh"), "#!/bin/sh\ncase \"$2\" in *caches*) echo '{\"actions_caches\":[]}';; esac\n", { mode: 0o755 });
    const git = (...a) => { const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: repo, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
    const put = (f) => { fs.mkdirSync(path.join(repo, "client"), { recursive: true }); fs.writeFileSync(path.join(repo, "client", f), `export const x = "${f}";\n`); git("add", "-A"); git("commit", "-qm", f); return git("rev-parse", "HEAD"); };
    git("init", "-q", "-b", "main");
    const old = put("z.js"); git("checkout", "-q", "-b", "pr"); put("pr.js");
    git("checkout", "-q", "main"); put("main.js"); git("update-ref", "refs/remotes/origin/main", "HEAD");
    git("checkout", "-q", "pr"); const behind = git("rev-parse", "HEAD"); git("merge", "-q", "--no-ff", "main", "-m", "merge main");
    const head = git("rev-parse", "HEAD");
    const units = (ref, at = head) => {   // no key: the run stops red after it has cut the diff, nothing is paid
      const env = { PATH: `${bin}:${path.dirname(process.execPath)}:${process.env.PATH}`, HOME: d, RUNNER_TEMP: d, GITHUB_WORKSPACE: repo, SCOUR_CACHE_DIR: path.join(d, "cache-" + ref + at), SCOUR_BASE_URL: "http://127.0.0.1:9", SCOUR_HEAVY: "off", PR_NUMBER: "1", BASE_SHA: old, BASE_REF: ref, HEAD_SHA: at, REPO: "o/r", PR: "1" };
      const r = spawnSync("bash", ["-c", body], { cwd: repo, encoding: "utf8", env });
      fs.rmSync(path.join(repo, ".blast"), { recursive: true, force: true });
      return /scour: (\d+) unit\(s\)/.exec(r.stderr)?.[1] ?? r.stderr;
    };
    assert.equal(units("main"), "1", "only the PR's file");
    assert.equal(units("main", behind), "1", "behind main, not merged: the same list");
    assert.equal(units("gone"), "2", "no such branch: the stored base sha, as before");
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test("mover seed (synthetic tray list): a missed child kind is one open item, also when the diff is too big for the model", async () => {
  const src = (last) => [
    'function weight(n) {', '  if (n.matches(".lid")) return 0;', '  if (n.matches(".tile")) return 5;', `  return ${last};`, '}',
    'function sortTray() {', '  const tray = document.querySelector("#tray");', '  [...tray.children].sort((a, b) => weight(a) - weight(b)).forEach(n => tray.append(n));', '}', ""].join("\n");
  const css = "#tray > .lid { margin: 0; }\n#tray > .tile { margin: 0; }\n#tray > .coupon { margin: 0; }\n";
  const read = (text) => (p) => (p === "client/t/tray.js" ? text : p === "client/t/tray.css" ? css : "");
  const diffOf = (text) => newFileDiff("client/t/tray.js", text.split("\n"));
  const fileList = ["client/t/tray.js", "client/t/tray.css"];
  const seeds = (text, diff = diffOf(text)) => moverSeeds({ diff, readFile: read(text), fileList });

  const miss = src("0");
  const [item, ...more] = seeds(miss);
  assert.equal(more.length, 0);
  assert.equal(item.anchor, "weight");
  assert.equal(item.cause, "moves children of #tray; child kind .coupon is not named: what key or place does it get?");
  assert.equal(item.hits[0].snippet.includes("tray.append(n)"), true);
  assert.equal(checkItems([item]).ok, false, "--check counts it");
  assert.equal(seeds(src('n.matches(".coupon") ? 2 : 0')).length, 0, "all kinds named");
  assert.equal(seeds(miss, "diff --git a/client/t/tray.js b/client/t/tray.js\n@@ -40,0 +40 @@\n+let unrelated = 1;\n").length, 0, "no changed mover");

  const r = await scour({ pr: "1", headSha: "a".repeat(40), baseSha: "b".repeat(40), now: 0, model: "m", blastJson: { tokens: [], specs: [] }, diff: diffOf(miss) + newFileDiff("client/t/more.js", ["let x = 1;"]),
    fileList, readFile: read(miss), labels: [], existingText: "", chunkChars: 100, maxChunks: 1, api: async () => assert.fail("a too-big diff must not call the model"), sleep: async () => {} });
  assert.deepEqual([r.ok, r.stopped], [false, true]);
  assert.deepEqual(parseJsonl(r.text).items.map(i => [i.kind, i.source, i.status]), [["mover", "script", "open"]]);
  const closed = toJsonl({ meta: null, items: [{ ...item, status: "false-positive", reason: "the coupon is never moved" }] });
  assert.equal(mergeItems({ existing: parseJsonl(closed).items, seeds: seeds(miss), llm: [] }).items[0].status, "false-positive");
  assert.equal(mergeItems({ existing: parseJsonl(closed).items, seeds: seeds(src("1")), llm: [] }).items[0].status, "open", "reopens when the function text changes");
});

test("known: a stored mover item is not in the text the model gets", async () => {
  const mover = { id: "m".repeat(40), file: "client/t/tray.js", anchor: "weight", kind: "mover", cause: "moves children of #tray", source: "script", cause_files: [], cause_hash: "", scoured_sha: "a".repeat(40), status: "open", reason: "", by: "", ts: "", hits: [{ line: 1, snippet: "x", why: "y" }] };
  const tracked = { ...mover, id: "l".repeat(40), anchor: "paint", kind: "literal", source: "llm" };
  const sent = [];
  const r = await scour({ pr: "1", headSha: "a".repeat(40), baseSha: "b".repeat(40), now: 0, model: "m", blastJson: { tokens: [], specs: [] }, diff: newFileDiff("client/t/new.js", ["let x = 1;"]),
    fileList: ["client/t/tray.js", "client/t/new.js"], readFile: (p) => (p === "client/t/new.js" ? "let x = 1;\n" : ""), labels: [], existingText: toJsonl({ meta: null, items: [mover, tracked] }),
    api: async (m) => { sent.push(m[1].content); return JSON.stringify({ need_files: [], items: [] }); }, sleep: async () => {} });
  assert.equal(r.ok, true);
  assert.equal(sent.length, 1, "one code unit sent to the model");
  assert.match(sent[0], /client\/t\/tray\.js :: paint \(literal\)/);
  assert.equal(sent[0].includes("weight (mover)"), false, "mover item left out of the known list");
});
