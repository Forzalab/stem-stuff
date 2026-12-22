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
import { makeLadder, chunkDiff, summarizeBanks, codemapGate, CODEMAP_CUTOFF, normNeed, extractNeed, codemapPages, callAnthropic, scourChunk, callOpenCode, MAX_TOKENS, UNAVAILABLE, scour, parseAnswer, parseJsonl, resume, quietMs, toJsonl } from "../tools/operations/blast-scour.mjs";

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

test("chunking: ~30000 chars, a file stays whole unless it alone exceeds the cap", () => {
  const f = (n, len) => `diff --git a/${n} b/${n}\n@@ -1 +1 @@\n${"x".repeat(len)}\n`;
  const diff = f("a", 20000) + f("b", 20000) + f("c", 3000) + f("d", 3000);
  const ch = chunkDiff(diff, 30000);
  assert.equal(ch.length, 2);
  assert.equal(ch.every(c => c.length <= 30000), true);
  assert.equal(ch[0].includes("diff --git a/a") && !ch[0].includes("diff --git a/b"), true);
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
  const r = await scour({ pr: "1", headSha: "a".repeat(40), baseSha: "b", now: Date.now(), model: "m", existingText: "", blastJson: null, deltaFiles: null, diff: "diff --git a/client/a.js b/client/a.js\n+x\n", fileList: [], readFile: () => "", labels: [], sameCode: () => false, api: null });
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

test("chunk cache: same sha+prompt replays verified chunks without calling api; model/prompt change misses", async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "blast-scour-cache-"));
  const blocker = path.join(os.tmpdir(), `blast-scour-block-${process.pid}-${Date.now()}`);
  try {
    const HEAD = "a".repeat(40);
    const diff = "diff --git a/client/a.css b/client/a.css\n@@ -1 +1 @@\n-a\n+b\n";
    const files = { "client/x.js": "// head\nconst inner = r - 4;\n" };
    const item = { file: "client/x.js", anchor: "inner", kind: "layout-math", cause: "--r 16->20", cause_file: "client/a.css", hits: [{ line: 2, snippet: "const inner = r - 4;", why: "assumes old radius" }] };
    const base = { pr: "5", headSha: HEAD, baseSha: "b".repeat(40), now: Date.parse("2026-12-21T00:00:00Z"), model: "m1", existingText: "", blastJson: null, deltaFiles: null, diff, fileList: ["client/x.js"], readFile: (p) => files[p] || "", labels: [], sameCode: () => false, cacheDir, sleep: async () => {} };
    let calls = 0;
    const logs = [];
    const api = async () => { calls++; return { text: JSON.stringify({ need_files: [], items: calls === 1 ? [item] : [] }), rung: "opencode-dsf", secs: 0.1 }; };
    const counts = [];
    for (let i = 0; i < 3; i++) { const r = await scour({ ...base, api, log: (s) => logs.push(s) }); counts.push(r.items.filter(x => x.source === "llm").length); }
    assert.deepEqual(counts, [1, 1, 1], "all 3 runs replay the cached chunk item");
    assert.equal(calls, 1, "api called once for 3 runs on the same sha/prompt");
    assert.equal(fs.readdirSync(cacheDir).filter(f => f.endsWith(".json")).length, 1, "one deterministic chunk cache file");
    assert.ok(logs.filter(l => /chunk cache hit/.test(l)).length >= 2, "cache hit logged");
    const rModel = await scour({ ...base, model: "m2", api, log: (s) => logs.push(s) });
    assert.equal(calls, 2, "model change misses the cache");
    assert.equal(rModel.items.filter(x => x.source === "llm").length, 0);
    const rPrompt = await scour({ ...base, model: "m2", fileList: ["client/x.js", "client/y.js"], api, log: (s) => logs.push(s) });
    assert.equal(calls, 3, "prompt change misses the cache");
    assert.equal(rPrompt.items.filter(x => x.source === "llm").length, 0);
    for (const f of fs.readdirSync(cacheDir)) if (f.endsWith(".json")) fs.writeFileSync(path.join(cacheDir, f), "not json");
    const rCorrupt = await scour({ ...base, api, log: (s) => logs.push(s) });
    assert.equal(calls, 4, "unreadable cache falls back to the API");
    assert.equal(rCorrupt.ok, true);
    fs.writeFileSync(blocker, "x");
    let wcalls = 0; const wlogs = [];
    const rWrite = await scour({ ...base, cacheDir: blocker, api: async () => { wcalls++; return { text: ANSWER, rung: "opencode-dsf", secs: 0.1 }; }, log: (s) => wlogs.push(s) });
    assert.equal(rWrite.ok, true, "cache write failure never fails the run");
    assert.equal(wcalls, 1);
    assert.ok(wlogs.some(l => /chunk cache write failed/.test(l)), wlogs.join("\n"));
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
    fs.rmSync(blocker, { force: true });
  }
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
  const base = { pr: "6", headSha: HEAD, baseSha: "c".repeat(40), now: Date.parse("2026-12-21T00:00:00Z"), model: "m", existingText: "", blastJson: null, deltaFiles: null, diff, fileList: ["client/x.js"], readFile: (p) => files[p] || "", labels: [], sameCode: () => false, chunkChars: 80, sleep: async () => {} };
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

test("resume: the last complete scour counts without a commit; marks in the branch win unless the item reopened later", () => {
  const anc = (a, b) => a < b;   // shas are letters in history order
  const J = (sha, items, pr = "7") => toJsonl({ meta: { meta: "blast-scour", scoured_sha: sha, pr }, items });
  const it = (id, status, x = {}) => ({ id, file: id, anchor: "a", kind: "assert", status, reason: status === "open" ? "" : "r", ...x });
  const run = (committed, state, head = "m") => { const r = resume({ committed, state, pr: "7", head, isAncestor: anc }); return [r.from, Object.fromEntries(parseJsonl(r.text).items.map(i => [i.id, i.status]))]; };
  assert.deepEqual(run("", ""), ["", {}], "nothing known: full read");
  assert.deepEqual(run("", J("c", [it("x", "open")])), ["c", { x: "open" }], "an uncommitted open item is not lost when the delta gets smaller");
  assert.deepEqual(run("", J("m", [])), ["m", {}], "same head again: nothing left to read");
  assert.deepEqual(run(J("c", [it("x", "remedied")]), J("c", [it("x", "open")])), ["c", { x: "remedied" }], "the mark wins");
  assert.deepEqual(run(J("b", [it("x", "remedied")]), J("c", [it("x", "open", { reopened_sha: "c" })])), ["c", { x: "open" }], "an old mark does not close a reopened item");
  assert.deepEqual(run(J("c", [it("x", "remedied", { reopened_sha: "c" })]), J("c", [it("x", "open", { reopened_sha: "c" })])), ["c", { x: "remedied" }], "a mark made after the reopen does");
  assert.deepEqual(run(J("d", [it("x", "remedied")]), J("c", [it("x", "open"), it("y", "open")])), ["d", { x: "remedied" }], "a newer committed scour wins whole");
  assert.deepEqual(run(J("c", [it("x", "open")]), J("z", [it("y", "open")])), ["c", { x: "open" }], "state not in this history (rebase): ignored");
  assert.deepEqual(run("", J("c", [], "8")), ["", {}], "another PR's state: ignored");
  assert.deepEqual(run("", J("c", []) + "{cut"), ["", {}], "unreadable state: ignored");
});

test("quietMs: counts from the push, never longer than the quiet time", () => {
  const now = Date.parse("2026-12-22T10:20:00Z"), q = (pushedAt, quietMin = "15") => quietMs({ pushedAt, quietMin, now }) / 6e4;
  assert.deepEqual([q("2026-12-22T10:10:00Z"), q("2026-12-22T10:00:00Z"), q(""), q("2027-01-01T00:00:00Z"), q("", undefined)], [5, 0, 15, 15, 15]);
  assert.equal(quietMs({ pushedAt: "", quietMin: "", now }), 0, "off by default (a hand run)");
});

test("a PR's life, whole script against a fake API: each piece of code is paid for once, and no unread code is skipped", async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "scour-life-")), repo = path.join(d, "repo"), seen = []; fs.mkdirSync(repo);
  let down = false;
  const server = createServer((q, s) => { let b = ""; q.on("data", c => (b += c)); q.on("end", () => {
    if (down) { s.statusCode = 400; s.end("no"); return; }
    seen.push(JSON.parse(b).messages[1].content); s.end(JSON.stringify({ choices: [{ message: { content: ANSWER }, finish_reason: "stop" }] }));
  }); });
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  const git = (...a) => { const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: repo, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  const commit = (files) => { for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); fs.writeFileSync(path.join(repo, f), t); } git("add", "-A"); git("commit", "-qm", "c"); };
  const read = async () => {   // -> [exit code, the files whose diff was sent]
    seen.length = 0; const env = { ...process.env, OPENCODE_API_KEY: "k", SCOUR_BASE_URL: `http://127.0.0.1:${server.address().port}`, SCOUR_CACHE_DIR: path.join(d, "cache"), SCOUR_HEAVY: "off" };
    for (const k of ["SCOUR_QUIET_MIN", "HEAD_SHA", "LABELS", "GITHUB_OUTPUT"]) delete env[k];
    const code = await new Promise(ok => spawn(process.execPath, [path.join(HERE, "../tools/operations/blast-scour.mjs"), "--repo", repo, "--pr", "7", "--base", "main"], { env, stdio: "ignore" }).on("close", ok));
    return [code, seen.flatMap(t => [...t.matchAll(/^diff --git a\/(\S+) /gm)].map(m => m[1])).sort()];
  };
  try {
    git("init", "-q", "-b", "main"); commit({ "client/base.js": "0\n", "client/old.js": "1\n2\n3\n4\n" }); git("checkout", "-q", "-b", "pr");
    commit({ "client/a.js": "1\n" }); assert.deepEqual(await read(), [0, ["client/a.js"]], "first read: the whole PR");
    assert.deepEqual(await read(), [0, []], "same head again (a label event): free");
    commit({ "client/b.js": "1\n" }); assert.deepEqual(await read(), [0, ["client/b.js"]], "a new commit: only the new diff, with nothing committed under .blast/");
    commit({ "client/c.js": "1\n" }); down = true; assert.equal((await read())[0], 1, "API down = red"); down = false;
    commit({ "client/d.js": "1\n" }); assert.deepEqual(await read(), [0, ["client/c.js", "client/d.js"]], "a failed read does not count as read");
    git("checkout", "-q", "main"); commit({ "client/base.js": "9\n" }); git("checkout", "-q", "pr"); git("merge", "-q", "--no-edit", "main");
    assert.deepEqual(await read(), [0, []], "merging main in: main's own files are not read again");
    git("mv", "client/old.js", "client/new.js"); git("commit", "-qm", "mv"); assert.deepEqual(await read(), [0, ["client/old.js"]], "a rename: the old path is in the diff");
    assert.match(seen[0], /rename from client\/old\.js/);
    git("commit", "-q", "--amend", "-m", "x"); assert.deepEqual(await read(), [0, ["client/a.js", "client/b.js", "client/c.js", "client/d.js", "client/old.js"]], "a force push drops the read sha: the whole PR again");
  } finally { server.close(); fs.rmSync(d, { recursive: true, force: true }); }
});

test("CI wiring: the paid read waits for every other job, and a label re-run can save its result", () => {
  const yml = fs.readFileSync(path.join(HERE, "..", ".github/workflows/tests.yml"), "utf8"), job = yml.slice(yml.indexOf("\n  blast-scour:"), yml.indexOf("\n  figure-relative:"));
  const list = (t) => /^    needs: \[(.*)\]/m.exec(t)[1].split(", ").sort();
  assert.deepEqual(list(job), list(yml.slice(yml.indexOf("\n  all:"))).filter(n => n !== "blast-scour" && n !== "live-ok"), "every gating job except the hand-set label");
  assert.equal(job.match(/^ +key: .*github\.run_id/gm).length, 2, "restore and save key are unique per run");
});

test("the script's own --self-test still passes", () => {
  const r = spawnSync(process.execPath, [path.join(HERE, "../tools/operations/blast-scour.mjs"), "--self-test"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
});
