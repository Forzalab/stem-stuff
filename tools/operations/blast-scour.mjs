#!/usr/bin/env node
/* BLAST-SCOUR gate (brain projects/calc/topics/blast-scour-gate-spec.md; builds on blast-radius.mjs, PR #789).
   Per PR: the deterministic blast-radius hits (specs that read a changed global token) PLUS an LLM scour (DeepSeek through the
   OpenCode API: JS reading CSS vars, layout math, px asserts the token scan cannot see) become ITEMS in a committed status store
   `.blast/pr-<N>.jsonl`. CI is red while any item is open or ask-user. Claude marks an item remedied / false-positive (non-empty
   reason) or ask-user (red until Tony answers). The CI job never pushes: it uploads the new JSONL as an artifact, the PR's Claude
   commits it.

   usage: node tools/operations/blast-scour.mjs [--pr <N>] [--repo <dir>] [--base <ref>] [--head <ref>] [--dry]
          (no flag)     scour: seed + LLM over the delta since the last scoured sha, merge into .blast/pr-<N>.jsonl, write it,
                        print the table. Exit 1 when the API is down after 1 retry ("scour unavailable: needs scour-ok-tony
                        override") unless a valid override is on file. --dry = print, write nothing.
          --check       read .blast/pr-<N>.jsonl, print the table, exit 1 on any open / ask-user item or a remedied /
                        false-positive item with an empty reason. No network.
          --scope       env FILES (newline list), AUTHOR, HEAD_REF: print `run=true|false` + `reason=...` (the job's skip rule).
          --self-test   fixture smoke (fake API response, no git, no network) and exit
   env:   OPENCODE_API_KEY  bearer key (never printed). SCOUR_MODEL (default MODEL below), SCOUR_BASE_URL (default BASE_URL below), SCOUR_EFFORT (reasoning_effort, default EFFORT below),
          SCOUR_CHUNK_CHARS (default 120000 of diff per call), SCOUR_MAX_CHUNKS (default 12; more = scour unavailable),
          PR_NUMBER, HEAD_SHA (the PR head, for the override), LABELS (newline list of the PR's labels), GITHUB_OUTPUT.

   Item (one JSONL line): { id: sha1(file|anchor|kind), file, anchor, kind: token|literal|js-read|layout-math|assert, cause,
   source: script|llm, cause_files, cause_hash, scoured_sha, status: open|remedied|false-positive|ask-user, reason, by, ts,
   hits: [{ line, snippet, why }] }.  Other line kinds: the meta line { meta: "blast-scour", scoured_sha, base_sha, ts, model, pr }
   and the override line { override: "scour-unavailable", head_sha, ts, by }.
   REOPEN rule ("anchor's code changed"): an item whose CAUSE changed reopens: a script item when its token's old -> new values
   differ (cause_hash), any item when the delta since the last scour touches one of its cause_files. Editing the affected test to
   fix the item does NOT reopen it (that would loop). Script items the token scan no longer finds are dropped; LLM items carry.
   OVERRIDE (option A, Tony Nov 28): no TOTP in CI. Tony types his OTP in chat, a brain hook verifies it, the orc adds the label
   `scour-ok-tony`. The scour-unavailable path passes only if that label is present AND the override line's head_sha is this PR's
   head (or a commit whose code tree differs only under .blast/) AND its ts is at most 30 min before the run.
   Directive 23: a gate script, not a regression test; its only test is --self-test. */
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
// Tony's key is an OpenCode GO subscription (brain scripts/ow row dsf = DeepSeek flash). The pay-as-you-go Zen path
// (https://opencode.ai/inference/openai/v1) answers 402 "Insufficient balance" for that key: never default to it.
const MODEL = "deepseek-v4.1-flash";   // Go model id of `ow dsf`; override with SCOUR_MODEL
const BASE_URL = "https://opencode.ai/inference/go/v1";   // Go chat-completions base (usage: <base>/usage); override with SCOUR_BASE_URL
const EFFORT = "high";   // reasoning_effort (ow uses max for dsf, high for --high); override with SCOUR_EFFORT
const OVERRIDE_LABEL = "scour-ok-tony";
const OVERRIDE_MAX_MIN = 30;
const KINDS = ["token", "literal", "js-read", "layout-math", "assert"];
const STATUSES = ["open", "remedied", "false-positive", "ask-user"];
const UNAVAILABLE = "scour unavailable: needs scour-ok-tony override";

/* == §ids == ids, JSONL, scope (pure) == */

export const itemId = (file, anchor, kind) => crypto.createHash("sha1").update(`${file}|${anchor}|${kind}`).digest("hex");
const sha1 = (s) => crypto.createHash("sha1").update(s).digest("hex");

export function parseJsonl(text) {
  const out = { meta: null, items: [], overrides: [], bad: [] };
  (text || "").split("\n").forEach((l, i) => {
    if (!l.trim()) return;
    let o; try { o = JSON.parse(l); } catch { out.bad.push(i + 1); return; }
    if (o && o.meta) out.meta = o; else if (o && o.override) out.overrides.push(o); else if (o && o.id) out.items.push(o); else out.bad.push(i + 1);
  });
  return out;
}

export function toJsonl({ meta, items, overrides = [] }) {
  const sorted = [...items].sort((a, b) => a.file.localeCompare(b.file) || a.anchor.localeCompare(b.anchor) || a.kind.localeCompare(b.kind));
  return [meta, ...sorted, ...overrides].filter(Boolean).map(o => JSON.stringify(o)).join("\n") + "\n";
}

const NOT_CODE = /(^|\/)(brain|docs|\.github|\.blast)\//;
export const isCodeFile = (f) => !/\.md$/i.test(f) && !NOT_CODE.test(f) && !/(^|\/)(LICENSE|CODEOWNERS)$/.test(f);

// The job's skip rule: not dependabot, and the diff touches code (not only *.md, brain/, docs/, .github/, .blast/).
export function scope({ files, author = "", headRef = "" }) {
  if (/^dependabot/.test(author) || /^dependabot\//.test(headRef)) return { run: false, reason: "dependabot PR" };
  const code = files.filter(isCodeFile);
  if (!code.length) return { run: false, reason: "diff touches no code (only *.md, brain, docs, .github, .blast)" };
  return { run: true, reason: `${code.length} code file(s)` };
}

/* == §seed == blast-radius.mjs --list --json -> items (pure) == */

const hash8 = (s) => sha1(s).slice(0, 12);

export function seedItems(j, sha = "") {
  const out = [], tok = new Map((j.tokens || []).map(t => [t.name, t]));
  for (const s of j.specs || []) {
    const byTok = new Map();   // token -> kind -> hits
    for (const h of s.hits || []) {
      const kind = h.kind === "literal" ? "literal" : "token";
      const k = h.token + "|" + kind;
      if (!byTok.has(k)) byTok.set(k, { token: h.token, kind, hits: [] });
      byTok.get(k).hits.push({ line: h.line, snippet: h.text, why: h.kind === "literal" ? "asserts an OLD literal value of the token" : h.kind === "root" ? "reads the root font-size" : "reads the token by name" });
    }
    if (!byTok.size && (s.why || []).some(w => /via helper/.test(w))) {   // helper-dragged spec: no own line hit, still in the blast list
      const m = /^(\S+) via helper/.exec(s.why.find(w => /via helper/.test(w)));
      if (m) byTok.set(m[1] + "|token", { token: m[1], kind: "token", hits: [{ line: 0, snippet: "", why: s.why.find(w => /via helper/.test(w)) }] });
    }
    for (const { token, kind, hits } of byTok.values()) {
      const t = tok.get(token);
      const cause = t ? `${token} ${t.old.length ? t.old.join(" ; ") : "(none)"} -> ${t.now.length ? t.now.join(" ; ") : "(removed)"}` : `${token} (via a changed token)`;
      out.push({ id: itemId(s.file, token, kind), file: s.file, anchor: token, kind, cause, source: "script", cause_files: t ? t.files : [], cause_hash: hash8(cause), scoured_sha: sha, status: "open", reason: "", by: "", ts: "", hits });
    }
  }
  return out;
}

/* == §merge == carry statuses, reopen on a changed cause (pure) == */

// existing: items from the committed JSONL; seeds: fresh script items (full recompute); llm: fresh LLM items (delta);
// deltaFiles: files changed since the last scoured sha (null = unknown / full scour). Returns { items, notes }.
export function mergeItems({ existing, seeds, llm, deltaFiles, sha }) {
  const notes = [], prev = new Map(existing.map(i => [i.id, i])), out = new Map();
  const touched = (it) => !!deltaFiles && (it.cause_files || []).some(f => deltaFiles.includes(f));
  const reopen = (it, why) => { notes.push(`reopened ${it.file} ${it.anchor}: ${why}`); return { ...it, status: "open", prev_status: it.status, prev_reason: it.reason || "", reason: "", by: "", ts: "" }; };
  const carry = (fresh, old) => {   // fresh = new data, old = stored status
    let it = { ...fresh, scoured_sha: old.scoured_sha || fresh.scoured_sha, status: old.status, reason: old.reason || "", by: old.by || "", ts: old.ts || "" };
    if (old.status !== "open" && old.cause_hash && fresh.cause_hash && old.cause_hash !== fresh.cause_hash) it = reopen(it, "its cause changed");
    else if (old.status !== "open" && touched(old)) it = reopen(it, "the delta touches its cause file");
    return it;
  };
  for (const s of seeds) out.set(s.id, prev.has(s.id) ? carry({ ...s, scoured_sha: sha }, prev.get(s.id)) : s);
  for (const l of llm) {
    if (out.has(l.id)) continue;
    out.set(l.id, prev.has(l.id) ? carry({ ...prev.get(l.id), hits: l.hits.length ? l.hits : prev.get(l.id).hits, scoured_sha: sha }, prev.get(l.id)) : l);
  }
  for (const [id, old] of prev) {   // not re-found: script items are dropped (the token scan is a full recompute), LLM items carry
    if (out.has(id) || old.source === "script") { if (!out.has(id)) notes.push(`dropped ${old.file} ${old.anchor}: the token scan no longer finds it`); continue; }
    out.set(id, old.status !== "open" && touched(old) ? reopen(old, "the delta touches its cause file") : old);
  }
  return { items: [...out.values()], notes };
}

/* == §check == the verdict (pure) == */

export function checkItems(items) {
  const problems = [];
  for (const it of items) {
    if (!STATUSES.includes(it.status)) problems.push(`${it.file} ${it.anchor}: unknown status "${it.status}"`);
    else if (it.status === "open") problems.push(`${it.file} ${it.anchor}: open`);
    else if (it.status === "ask-user") problems.push(`${it.file} ${it.anchor}: ask-user (red until Tony answers)`);
    else if (!String(it.reason || "").trim()) problems.push(`${it.file} ${it.anchor}: ${it.status} needs a non-empty reason`);
  }
  return { ok: !problems.length, problems };
}

export function table(items) {
  const rows = [...items].sort((a, b) => a.file.localeCompare(b.file) || a.anchor.localeCompare(b.anchor)).map(i => [i.status, i.kind, i.source === "llm" ? "llm" : "scr", i.file, i.anchor, i.cause, i.reason || ""].map(c => String(c).replace(/\s+/g, " ")));
  const head = ["status", "kind", "src", "file", "anchor", "cause", "reason"], cap = [14, 12, 3, 44, 30, 44, 50];
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "~" : s);
  const w = head.map((h, c) => Math.min(cap[c], Math.max(h.length, ...rows.map(r => r[c].length))));
  const line = (r) => r.map((c, k) => cut(c, w[k]).padEnd(w[k])).join("  ").trimEnd();
  return [line(head), line(w.map(n => "-".repeat(n))), ...rows.map(line)].join("\n");
}

/* == §override == (pure, injected clock and tree check) == */

// lines: the override objects of the JSONL. sameCode(sha) -> true when sha's code equals the PR head's (differs only under .blast/).
export function overrideOk({ overrides, labels, headSha, now, sameCode = () => false }) {
  if (!labels.includes(OVERRIDE_LABEL)) return { ok: false, why: `label ${OVERRIDE_LABEL} is missing` };
  if (!headSha) return { ok: false, why: "no head sha to bind the override to" };
  const why = [];
  for (const o of overrides) {
    if (o.override !== "scour-unavailable") continue;
    const ts = Date.parse(o.ts || o.totp_ts || "");
    if (!(ts > 0)) { why.push("override ts is not a date"); continue; }
    const age = (now - ts) / 6e4;
    if (age > OVERRIDE_MAX_MIN) { why.push(`override is ${Math.round(age)} min old (max ${OVERRIDE_MAX_MIN})`); continue; }
    if (age < -2) { why.push("override ts is in the future"); continue; }
    if (o.head_sha !== headSha && !(o.head_sha && sameCode(o.head_sha))) { why.push(`override head_sha ${String(o.head_sha).slice(0, 9)} is not this head ${headSha.slice(0, 9)}`); continue; }
    return { ok: true, why: `override by ${o.by || "?"} at ${o.ts || o.totp_ts}` };
  }
  return { ok: false, why: why.length ? why.join("; ") : "no override line in the JSONL" };
}

/* == §chunks == diff -> prompt-sized pieces (pure) == */

export function chunkDiff(diff, max) {
  const files = diff.split(/^(?=diff --git )/m).filter(Boolean), out = [];
  let cur = "";
  const push = () => { if (cur) out.push(cur); cur = ""; };
  for (const f of files) {
    if (f.length <= max) { if (cur.length + f.length > max) push(); cur += f; continue; }
    const [head, ...hunks] = f.split(/^(?=@@ )/m);   // one file bigger than a chunk: split at hunks, repeat its header
    let piece = head;
    for (const h of hunks) {
      if (piece.length + h.length > max && piece !== head) { if (cur.length + piece.length > max) push(); cur += piece; push(); piece = head; }
      piece += h.length > max ? h.slice(0, max) + "\n[... hunk cut ...]\n" : h;
    }
    if (cur.length + piece.length > max) push();
    cur += piece;
  }
  push();
  return out;
}

/* == §llm == prompt, API call, validation (the network is injected) == */

const SYSTEM = `You are the BLAST-SCOUR reviewer of a web app repo (plain JS/CSS client, Playwright + node smoke specs). You get a git diff chunk and the repo file list.
Find code OUTSIDE the diff that silently depends on what the diff changed and may now break or lie: JS that reads a changed CSS custom property or computed style, layout math that hardcodes the old size / radius / gap / offset, px or colour asserts in specs, selectors or class names that were renamed or removed, other CSS that repeats an old literal, text a spec asserts that the diff reworded. Only dependencies, never style nits, never the diff's own lines.
Reply with ONE JSON object and nothing else:
{"need_files": ["path", ...], "items": [{"file": "<existing repo path from the file list>", "anchor": "<function name, §section, selector or test title inside that file>", "kind": "token|literal|js-read|layout-math|assert", "cause": "<short: what changed, e.g. --r-surface 16->20>", "cause_file": "<the diff file that changed it>", "hits": [{"line": <int>, "snippet": "<the exact source line text>", "why": "<why it breaks>"}]}]}
You cannot see file contents unless you ask: put up to 12 paths you need to read in need_files (items may then be empty); you will get them in the next message and must then answer with "need_files": [] and the final items. Every hit snippet must be an exact line of a file you were shown. If nothing depends on the change, answer {"need_files": [], "items": []}.`;

export function buildMessages({ chunk, fileList, known = [], files = null }) {
  const knownTxt = known.length ? `\nAlready tracked, do NOT report again:\n${known.map(k => `- ${k.file} :: ${k.anchor} (${k.kind})`).join("\n")}\n` : "";
  const user = `Repo file list (${fileList.length} paths):\n${fileList.join("\n")}\n${knownTxt}\nDiff chunk:\n${chunk}`;
  const msgs = [{ role: "system", content: SYSTEM }, { role: "user", content: user }];
  if (files) msgs.push({ role: "user", content: "Contents of the files you asked for (numbered `line| text`). Answer now with the final JSON, need_files = [].\n" + Object.entries(files).map(([p, t]) => `=== ${p}\n${t}`).join("\n") });
  return msgs;
}

export function numbered(text, cap = 60000) {
  const s = text.split("\n").map((l, i) => `${i + 1}| ${l}`).join("\n");
  return s.length > cap ? s.slice(0, cap) + "\n[... file cut ...]" : s;
}

const strip = (t) => t.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();

// Parse + validate the model's JSON text. Throws on a malformed shape (counts as an API failure: 1 retry). Returns { need, items }.
export function parseAnswer(content, { fileList, diffFiles }) {
  let o; try { o = JSON.parse(strip(String(content || ""))); } catch (e) { throw new Error("model reply is not JSON"); }
  if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("model reply is not a JSON object");
  const need = o.need_files === undefined ? [] : o.need_files;
  if (!Array.isArray(need) || need.some(p => typeof p !== "string")) throw new Error("need_files is not a string list");
  if (!Array.isArray(o.items)) throw new Error("items is not a list");
  const known = new Set(fileList), items = [], dropped = [];
  for (const x of o.items) {
    const bad = !x || typeof x.file !== "string" || typeof x.anchor !== "string" || !x.anchor.trim() || !KINDS.includes(x.kind) || typeof x.cause !== "string" || !Array.isArray(x.hits) || x.hits.some(h => !h || !Number.isInteger(h.line) || typeof h.snippet !== "string" || typeof h.why !== "string");
    if (bad) throw new Error("an item does not match the schema: " + JSON.stringify(x).slice(0, 160));
    if (!known.has(x.file)) { dropped.push(`${x.file}: not in the file list`); continue; }
    items.push({ file: x.file, anchor: x.anchor.trim(), kind: x.kind, cause: x.cause.trim().slice(0, 200), cause_file: typeof x.cause_file === "string" && diffFiles.includes(x.cause_file) ? x.cause_file : "", hits: x.hits });
  }
  return { need: need.filter(p => known.has(p)).slice(0, 12), items, dropped };
}

// A hit must quote a real line: keep it (line corrected to where the text really is) or drop it. An item with no real hit is dropped.
export function verifyItems(items, readFile) {
  const kept = [], dropped = [], cache = new Map();
  const lines = (f) => { if (!cache.has(f)) { let t = ""; try { t = readFile(f) || ""; } catch { /* missing */ } cache.set(f, t.split("\n")); } return cache.get(f); };
  const norm = (s) => s.replace(/\s+/g, " ").trim();
  for (const it of items) {
    const L = lines(it.file), hits = [];
    for (const h of it.hits) {
      const sn = norm(h.snippet); if (!sn) continue;
      let at = -1;
      if (h.line >= 1 && h.line <= L.length && norm(L[h.line - 1]).includes(sn)) at = h.line - 1;
      else at = L.findIndex(l => norm(l).includes(sn));
      if (at >= 0) hits.push({ line: at + 1, snippet: norm(L[at]).slice(0, 140), why: h.why });
    }
    if (hits.length) kept.push({ ...it, hits }); else dropped.push(`${it.file} ${it.anchor}: no hit matches a real line`);
  }
  return { kept, dropped };
}

// OpenAI-compatible chat completions. Never logs the key; error text is scrubbed.
export async function callOpenCode(messages, { key, model, baseUrl, fetchFn = fetch }) {
  const res = await fetchFn(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "x-opencode-session": "blast-scour" },
    body: JSON.stringify({ model, messages, temperature: 0, max_tokens: 32000, reasoning_effort: process.env.SCOUR_EFFORT || EFFORT, response_format: { type: "json_object" } }),
    signal: AbortSignal.timeout(240000),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${body.slice(0, 200)}`.split(key).join("***"));
  let j; try { j = JSON.parse(body); } catch { throw new Error("API reply is not JSON"); }
  const c = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  if (typeof c !== "string" || !c.trim()) throw new Error("API reply has no message content");
  return c;
}

// One diff chunk -> verified items. api(messages) -> text. Up to 2 rounds (round 1 may ask for files). Each api call retries once.
export async function scourChunk({ chunk, fileList, known, diffFiles, readFile, api, sleep = (ms) => new Promise(r => setTimeout(r, ms)) }) {
  const ask = async (messages) => {
    let last;
    for (let a = 0; a < 2; a++) {
      try { return parseAnswer(await api(messages), { fileList, diffFiles }); }
      catch (e) { last = e; if (a === 0) await sleep(2000); }
    }
    throw last;
  };
  let r = await ask(buildMessages({ chunk, fileList, known }));
  const items = [...r.items], dropped = [...r.dropped];
  if (r.need.length) {
    const files = {}; for (const p of r.need) { try { files[p] = numbered(readFile(p) || ""); } catch { /* unreadable: skip */ } }
    r = await ask(buildMessages({ chunk, fileList, known, files }));
    items.push(...r.items); dropped.push(...r.dropped);
  }
  const v = verifyItems(items, readFile);
  return { items: v.kept, dropped: [...dropped, ...v.dropped] };
}

export function llmItems(raw, sha) {
  return raw.map(r => ({ id: itemId(r.file, r.anchor, r.kind), file: r.file, anchor: r.anchor, kind: r.kind, cause: r.cause, source: "llm", cause_files: r.cause_file ? [r.cause_file] : [], cause_hash: "", scoured_sha: sha, status: "open", reason: "", by: "", ts: "", hits: r.hits }));
}

/* == §scour == the whole run, all IO injected (so --self-test needs no git or network) == */

// ctx: { pr, headSha, baseSha, now, model, existingText, blastJson, deltaFiles (null = full), diff (the delta diff text),
//        fileList, readFile, api (null = no key), labels, sameCode, chunkChars, maxChunks, log }
// Returns { ok, text (new JSONL), items, notes, unavailable, itemsChanged }.
export async function scour(ctx) {
  const log = ctx.log || (() => {});
  const ex = parseJsonl(ctx.existingText);
  const seeds = seedItems(ctx.blastJson || { tokens: [], specs: [] }, ctx.headSha);
  const diffFiles = ctx.deltaFiles || [];
  let raw = [], unavailable = "";
  const codeFiles = (ctx.deltaFiles || []).filter(isCodeFile);
  const needLlm = ctx.deltaFiles === null ? !!ctx.diff.trim() : codeFiles.length > 0;
  if (needLlm) {
    try {
      if (!ctx.api) throw new Error("OPENCODE_API_KEY is not set");
      const chunks = chunkDiff(ctx.diff, ctx.chunkChars || 120000);
      if (chunks.length > (ctx.maxChunks || 12)) throw new Error(`diff is ${chunks.length} chunks, cap ${ctx.maxChunks || 12}`);
      const known = ex.items.map(i => ({ file: i.file, anchor: i.anchor, kind: i.kind }));
      for (const [n, chunk] of chunks.entries()) {
        const r = await scourChunk({ chunk, fileList: ctx.fileList, known, diffFiles: ctx.diffFiles || [...chunk.matchAll(/^diff --git a\/(\S+) b\//gm)].map(m => m[1]), readFile: ctx.readFile, api: ctx.api, sleep: ctx.sleep });
        log(`scour: chunk ${n + 1}/${chunks.length}: ${r.items.length} item(s)${r.dropped.length ? `, ${r.dropped.length} dropped (${r.dropped.slice(0, 3).join("; ")})` : ""}`);
        raw.push(...r.items);
      }
    } catch (e) { unavailable = String(e.message || e); }
  } else log("scour: the delta touches no code: LLM pass skipped");
  if (unavailable) {
    const o = overrideOk({ overrides: ex.overrides, labels: ctx.labels || [], headSha: ctx.headSha, now: ctx.now, sameCode: ctx.sameCode });
    log(`scour: API failed (${unavailable})`);
    if (!o.ok) return { ok: false, unavailable: `${UNAVAILABLE} (${o.why})`, items: ex.items, text: ctx.existingText || "", notes: [], itemsChanged: false };
    log(`scour: override accepted: ${o.why}. The LLM pass is SKIPPED for this head.`);
  }
  const m = mergeItems({ existing: ex.items, seeds, llm: llmItems(raw, ctx.headSha), deltaFiles: ctx.deltaFiles, sha: ctx.headSha });
  // when the LLM pass did not run (override), keep the old scoured_sha so the next run re-scours that delta
  const meta = { meta: "blast-scour", scoured_sha: unavailable && ex.meta ? ex.meta.scoured_sha : ctx.headSha, base_sha: ctx.baseSha, ts: new Date(ctx.now).toISOString(), model: ctx.model, pr: ctx.pr };
  const text = toJsonl({ meta, items: m.items, overrides: ex.overrides });
  const strip = (t) => parseJsonl(t).items.map(i => JSON.stringify(i)).sort().join("\n");
  return { ok: true, unavailable: "", items: m.items, text, notes: m.notes, itemsChanged: strip(text) !== strip(ctx.existingText || "") };
}

/* == §git == the real IO == */

function git(repo, args, opt = {}) {
  const r = spawnSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 1 << 29, ...opt });
  return { ok: r.status === 0, out: r.stdout || "", err: r.stderr || "" };
}
const EXCL = [":(exclude).blast", ":(exclude)*.lock", ":(exclude)package-lock.json", ":(exclude)client/vendor", ":(exclude)*.min.js"];
const SKIP_LIST = /(^|\/)(node_modules|vendor|\.blast)\/|\.(png|jpe?g|gif|webp|ico|svg|woff2?|ttf|otf|mp4|pdf|lock)$/i;

function gather({ repo, base, head, pr }) {
  const cands = base ? [base] : ["origin/main", "main"];
  let mb = null;
  for (const c of cands) { const r = git(repo, ["merge-base", c, head]); if (r.ok) { mb = r.out.trim(); break; } }
  if (!mb) throw new Error(`no base ref (${base || "origin/main or main"}); fetch it or pass --base`);
  const jf = path.join(repo, ".blast", `pr-${pr}.jsonl`);
  const existingText = fs.existsSync(jf) ? fs.readFileSync(jf, "utf8") : "";
  const last = parseJsonl(existingText).meta?.scoured_sha || "";
  const delta = last && last !== head && git(repo, ["merge-base", "--is-ancestor", last, head]).ok;   // false after a rebase / force push: full scour
  const from = delta ? last : mb;
  const names = git(repo, ["diff", "--name-only", from, head, "--", ".", ...EXCL]).out.split("\n").filter(Boolean);
  const diff = git(repo, ["diff", "--no-color", "-U3", from, head, "--", ".", ...EXCL]).out;
  const fileList = git(repo, ["ls-tree", "-r", "--name-only", head]).out.split("\n").filter(f => f && !SKIP_LIST.test(f)).slice(0, 8000);
  const bj = spawnSync(process.execPath, [path.join(HERE, "blast-radius.mjs"), "--list", "--json", "--repo", repo, "--base", mb, "--head", head], { encoding: "utf8", maxBuffer: 1 << 28 });
  if (bj.status !== 0) throw new Error("blast-radius --list --json failed: " + (bj.stderr || "").trim().split("\n").pop());
  const blastJson = JSON.parse(bj.stdout);
  const readFile = (p) => git(repo, ["show", `${head}:${p}`]).out;
  const sameCode = (sha) => { const r = git(repo, ["diff", "--name-only", sha, head]); return r.ok && r.out.split("\n").filter(Boolean).every(f => f.startsWith(".blast/")); };
  return { baseSha: mb, existingText, deltaFiles: delta ? names : null, diff, fileList, blastJson, readFile, sameCode, jsonlPath: jf };
}

/* == §main == */

const labelsOf = () => (process.env.LABELS || "").split("\n").map(s => s.trim()).filter(Boolean);

function printCheck(items) {
  console.log(items.length ? table(items) : "blast-scour: no items.");
  const c = checkItems(items);
  for (const p of c.problems) console.error(`blast-scour: ${p}`);
  if (c.ok) console.error(`blast-scour: ${items.length} item(s), none open. OK.`);
  else console.error(`blast-scour: BLOCKED, ${c.problems.length} problem(s). Mark each item in .blast/pr-<N>.jsonl as remedied / false-positive (with a reason), or ask-user.`);
  return c.ok ? 0 : 1;
}

async function main(argv) {
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const has = (k) => argv.includes(k);
  if (has("--self-test")) return selfTest();
  if (has("--scope")) {
    const r = scope({ files: (process.env.FILES || "").split("\n").filter(Boolean), author: process.env.AUTHOR || "", headRef: process.env.HEAD_REF || "" });
    console.log(`run=${r.run}\nreason=${r.reason}`); return 0;
  }
  const repo = path.resolve(arg("--repo") || path.join(HERE, "../.."));
  const pr = arg("--pr") || process.env.PR_NUMBER;
  if (!/^\d+$/.test(pr || "")) { console.error("blast-scour: need --pr <N> (or PR_NUMBER)"); return 2; }
  const jf = path.join(repo, ".blast", `pr-${pr}.jsonl`);
  if (has("--check")) {
    const ex = parseJsonl(fs.existsSync(jf) ? fs.readFileSync(jf, "utf8") : "");
    if (ex.bad.length) { console.error(`blast-scour: unreadable JSONL line(s): ${ex.bad.join(", ")}`); return 1; }
    return printCheck(ex.items);
  }
  const head = arg("--head") || "HEAD";
  const headSha = process.env.HEAD_SHA || git(repo, ["rev-parse", head]).out.trim();
  let g;
  try { g = gather({ repo, base: arg("--base"), head, pr }); } catch (e) { console.error("blast-scour: " + e.message); return 1; }
  const key = process.env.OPENCODE_API_KEY || "", model = process.env.SCOUR_MODEL || MODEL, baseUrl = process.env.SCOUR_BASE_URL || BASE_URL;
  const r = await scour({
    pr, headSha: git(repo, ["rev-parse", head]).out.trim() || headSha, baseSha: g.baseSha, now: Date.now(), model, existingText: g.existingText, blastJson: g.blastJson,
    deltaFiles: g.deltaFiles, diff: g.diff, fileList: g.fileList, readFile: g.readFile, sameCode: g.sameCode, labels: labelsOf(),
    chunkChars: +process.env.SCOUR_CHUNK_CHARS || 120000, maxChunks: +process.env.SCOUR_MAX_CHUNKS || 12,
    api: key ? (m) => callOpenCode(m, { key, model, baseUrl }) : null, log: (s) => console.error(s),
  });
  if (!r.ok) { console.error(`blast-scour: ${r.unavailable}`); return 1; }
  for (const n of r.notes) console.error(`blast-scour: ${n}`);
  if (!has("--dry") && (r.items.length || g.existingText)) { fs.mkdirSync(path.dirname(jf), { recursive: true }); fs.writeFileSync(jf, r.text); }
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `items_changed=${r.itemsChanged}\n`);
  console.error(r.itemsChanged ? `blast-scour: ${path.relative(repo, jf)} CHANGED: commit it to the PR branch (the CI artifact has it), then mark each open item.` : "blast-scour: the committed JSONL is up to date.");
  console.log(r.items.length ? table(r.items) : "blast-scour: no items.");
  return 0;
}

/* == §self-test == fake API response, no git, no network == */

async function selfTest() {
  const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) { console.error(`self-test FAIL ${m}\n  got  ${JSON.stringify(a)}\n  want ${JSON.stringify(b)}`); process.exit(1); } };
  const NOW = Date.parse("2026-11-28T20:00:00Z"), HEAD = "a".repeat(40), HEAD2 = "b".repeat(40);
  const specText = ["// spec", "const r = await tok(p, '--r-surface');", "await expect(box).toHaveCSS('border-radius', '16px');", "const pad = 16 + 4; // layout math", ""].join("\n");
  const files = { "tests/a.pw.mjs": specText, "client/x.js": "const r = parseFloat(getComputedStyle(el).getPropertyValue('--r-surface'));\nconst inner = r - 4;\n" };
  const fileList = ["client/x.js", "client/app.css", "tests/a.pw.mjs", "tests/b.smoke.mjs"];
  const blastJson = { tokens: [{ name: "--r-surface", old: ["16px"], now: ["20px"], files: ["client/app.css"] }],
    specs: [{ file: "tests/a.pw.mjs", why: ["--r-surface name L2"], hits: [{ token: "--r-surface", line: 2, kind: "name", text: "const r = await tok(p, '--r-surface');" }, { token: "--r-surface", line: 3, kind: "literal", text: "await expect(box).toHaveCSS('border-radius', '16px');" }] }] };
  // 1. seed
  const seeds = seedItems(blastJson, HEAD);
  eq(seeds.map(s => s.kind).sort(), ["literal", "token"], "a name hit and a literal hit are two items");
  eq(seeds[0].id, itemId("tests/a.pw.mjs", "--r-surface", seeds[0].kind), "stable id = sha1(file|anchor|kind)");
  eq(seeds[0].cause, "--r-surface 16px -> 20px", "cause text");
  // 2. the fake API: round 1 asks for client/x.js, round 2 answers (one real hit, one hallucinated line text, one file not in the list)
  const diff = "diff --git a/client/app.css b/client/app.css\n--- a/client/app.css\n+++ b/client/app.css\n@@ -1 +1 @@\n-:root{--r-surface:16px}\n+:root{--r-surface:20px}\n";
  const calls = [];
  const reply = (o) => JSON.stringify(o);
  const script = [
    reply({ need_files: ["client/x.js", "nope.js"], items: [] }),
    "```json\n" + reply({ need_files: [], items: [
      { file: "client/x.js", anchor: "innerRadius", kind: "js-read", cause: "--r-surface 16->20", cause_file: "client/app.css", hits: [{ line: 9, snippet: "const inner = r - 4;", why: "inner radius math assumes 16" }] },
      { file: "client/x.js", anchor: "ghost", kind: "assert", cause: "x", cause_file: "client/app.css", hits: [{ line: 1, snippet: "this text is not in the file", why: "hallucinated" }] },
      { file: "tests/zzz.mjs", anchor: "t", kind: "assert", cause: "x", cause_file: "client/app.css", hits: [{ line: 1, snippet: "x", why: "x" }] }] }) + "\n```",
  ];
  let n = 0;
  const api = async (m) => { calls.push(m); return script[n++]; };
  const base = { pr: "9", headSha: HEAD, baseSha: "c".repeat(40), now: NOW, model: "m", blastJson, deltaFiles: null, diff, fileList, readFile: (p) => files[p] || "", labels: [], sameCode: () => false, sleep: async () => {} };
  const r1 = await scour({ ...base, existingText: "", api });
  eq(calls.length, 2, "two rounds of API calls");
  eq(calls[1][calls[1].length - 1].content.includes("1| const r = parseFloat"), true, "round 2 carries the requested file, numbered");
  eq(r1.items.map(i => i.anchor).sort(), ["--r-surface", "--r-surface", "innerRadius"], "seeds + the one verified LLM item (hallucinated hit and unknown file dropped)");
  const llm = r1.items.find(i => i.source === "llm");
  eq([llm.hits[0].line, llm.cause_files, llm.status], [2, ["client/app.css"], "open"], "LLM hit line corrected to the real line; new item is open");
  eq(r1.itemsChanged, true, "new items = changed");
  // 3. check: all open -> red; mark -> green; empty reason -> red; ask-user -> red
  eq(checkItems(r1.items).ok, false, "open items block");
  const mark = (items, f) => items.map((i, k) => f(i, k));
  const done = mark(r1.items, (i) => ({ ...i, status: "remedied", reason: "spec updated to 20px" }));
  eq(checkItems(done).ok, true, "all remedied with reasons = green");
  eq(checkItems(mark(done, (i, k) => (k === 0 ? { ...i, reason: " " } : i))).ok, false, "remedied with a blank reason blocks");
  eq(checkItems(mark(done, (i, k) => (k === 0 ? { ...i, status: "ask-user" } : i))).ok, false, "ask-user blocks");
  eq(checkItems(mark(done, (i, k) => (k === 0 ? { ...i, status: "false-positive", reason: "" } : i))).ok, false, "false-positive needs a reason");
  // 4. carry: re-scour with a delta that does not touch the cause = statuses carried, no new API call needed for a non-code delta
  const committed = toJsonl({ meta: r1.items.length && { meta: "blast-scour", scoured_sha: HEAD, base_sha: "c", ts: "t", model: "m", pr: "9" }, items: done });
  const r2 = await scour({ ...base, headSha: HEAD2, existingText: committed, deltaFiles: ["tests/a.pw.mjs"], diff: "diff --git a/tests/a.pw.mjs b/tests/a.pw.mjs\n@@ -1 +1 @@\n-a\n+b\n", api: async () => reply({ need_files: [], items: [] }) });
  eq(r2.items.every(i => i.status === "remedied"), true, "statuses carry when the delta does not touch the cause");
  eq(r2.itemsChanged, false, "a carry with nothing new does not ask for a commit (scoured_sha stays the sha that found the item)");
  // 5. reopen: (a) the token value changed again, (b) the delta touches an LLM item's cause file
  const bj2 = { ...blastJson, tokens: [{ ...blastJson.tokens[0], now: ["24px"] }] };
  const r3 = await scour({ ...base, headSha: HEAD2, existingText: committed, blastJson: bj2, deltaFiles: ["client/app.css"], diff, api: async () => reply({ need_files: [], items: [] }) });
  const byKind = Object.fromEntries(r3.items.map(i => [i.source + ":" + i.kind, i.status]));
  eq(byKind["script:token"], "open", "script item reopens when old -> new changed");
  eq(byKind["llm:js-read"], "open", "LLM item reopens when the delta touches its cause file");
  eq(r3.items.find(i => i.source === "llm").prev_status, "remedied", "reopened item remembers its old status");
  eq(r3.notes.length >= 2, true, "reopen is reported");
  // 6. a script item the token scan no longer finds is dropped; an LLM item carries
  const r4 = await scour({ ...base, headSha: HEAD2, existingText: committed, blastJson: { tokens: [], specs: [] }, deltaFiles: ["README.md"], diff: "", api: null });
  eq(r4.items.map(i => i.source), ["llm"], "obsolete script items dropped, LLM item carried (no LLM call for a non-code delta)");
  // 7. API down: 1 retry then unavailable; override rules
  let tries = 0;
  const down = async () => { tries++; throw new Error("HTTP 503"); };
  const r5 = await scour({ ...base, existingText: "", api: down });
  eq([r5.ok, tries], [false, 2], "1 retry, then unavailable");
  eq(r5.unavailable.startsWith(UNAVAILABLE), true, "message says needs scour-ok-tony override");
  const ov = (o) => toJsonl({ meta: null, items: [], overrides: [{ override: "scour-unavailable", head_sha: HEAD, ts: new Date(NOW - 10 * 6e4).toISOString(), by: "orc", ...o }] });
  const withOv = async (text, labels, sameCode) => (await scour({ ...base, existingText: text, api: down, labels, sameCode })).ok;
  eq(await withOv(ov({}), ["scour-ok-tony"]), true, "label + head sha + fresh ts = accepted");
  eq(await withOv(ov({}), []), false, "no label = refused");
  eq(await withOv(ov({ head_sha: HEAD2 }), ["scour-ok-tony"]), false, "another head sha = refused");
  eq(await withOv(ov({ head_sha: HEAD2 }), ["scour-ok-tony"], (s) => s === HEAD2), true, "a head whose code tree differs only under .blast/ = accepted");
  eq(await withOv(ov({ ts: new Date(NOW - 31 * 6e4).toISOString() }), ["scour-ok-tony"]), false, "31 min old = refused");
  eq(await withOv(ov({ ts: new Date(NOW + 10 * 6e4).toISOString() }), ["scour-ok-tony"]), false, "ts in the future = refused");
  eq((await scour({ ...base, existingText: "", api: null })).ok, false, "no key = unavailable");
  // 8. validation, chunking, scope
  let threw = ""; try { parseAnswer("not json", { fileList, diffFiles: [] }); } catch (e) { threw = e.message; }
  eq(threw, "model reply is not JSON", "non-JSON reply is a failure");
  threw = ""; try { parseAnswer(reply({ items: [{ file: "client/x.js", anchor: "a", kind: "bogus", cause: "c", hits: [] }] }), { fileList, diffFiles: [] }); } catch (e) { threw = e.message; }
  eq(threw.startsWith("an item does not match the schema"), true, "bad kind fails the schema");
  const big = ["a", "b", "c"].map(f => `diff --git a/${f} b/${f}\n@@ -1 +1 @@\n${"x".repeat(60)}\n`).join("");
  eq(chunkDiff(big, 130).length, 3, "chunks respect the cap"); eq(chunkDiff(big, 1e6).length, 1, "one chunk when it fits");
  eq(scope({ files: ["README.md", "brain/x.txt", ".github/a.yml", ".blast/pr-1.jsonl"] }).run, false, "docs-only diff is skipped");
  eq(scope({ files: ["README.md", "client/a.css"] }).run, true, "a code file runs");
  eq(scope({ files: ["client/a.css"], author: "dependabot[bot]" }).run, false, "dependabot skipped");
  eq(scope({ files: ["client/a.css"], headRef: "dependabot/npm/x" }).run, false, "dependabot branch skipped");
  const rt = parseJsonl(toJsonl({ meta: { meta: "blast-scour", scoured_sha: "s" }, items: done, overrides: [{ override: "scour-unavailable", head_sha: "h", ts: "t" }] }));
  eq([rt.items.length, rt.overrides.length, rt.meta.scoured_sha, rt.bad.length], [done.length, 1, "s", 0], "JSONL round trip");
  eq(table(done).split("\n").length, done.length + 2, "table = header + rule + rows");
  console.log("blast-scour self-test: ok");
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error("blast-scour: " + (e && e.stack || e)); process.exit(1); });
