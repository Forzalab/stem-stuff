#!/usr/bin/env node
/* BLAST-SCOUR gate (brain projects/calc/topics/blast-scour-gate-spec.md; builds on blast-radius.mjs, PR #789).
   Per PR: the deterministic blast-radius hits (specs that read a changed global token) PLUS an LLM scour (DeepSeek through the
   OpenCode API: JS reading CSS vars, layout math, px asserts the token scan cannot see) become ITEMS in a committed status store
   `.blast/pr-<N>.jsonl`. A second script seed (§movers) asks about code that moves or orders nodes. CI is red while any item is open or ask-user. Claude marks an item remedied / false-positive (non-empty
   reason) or ask-user (red until Tony answers). The CI job never pushes: it uploads the new JSONL as an artifact, the PR's Claude
   commits it.

   usage: node tools/operations/blast-scour.mjs [--pr <N>] [--repo <dir>] [--base <ref>] [--head <ref>] [--dry]
          (no flag)     scour: seed + LLM over every piece of the PR's diff not read yet, merge into .blast/pr-<N>.jsonl, write it,
                        print the table. Exit 1 when the API is down ("scour unavailable: fallback = manual box-seat r1/r2/r3
                        DeepSeek scour, then Tony's scour-ok-tony tag") unless a valid override is on file. --dry = print, write nothing (no chunk cache either).
          --check       read .blast/pr-<N>.jsonl, print the table, exit 1 on any open / ask-user item or a remedied /
                        false-positive item with an empty reason. No network.
          --scope       env FILES (newline list), AUTHOR, HEAD_REF: print `run=true|false` + `reason=...` (the job's skip rule).
          --self-test   fixture smoke (fake API response, no git, no network) and exit
          --codemap-gate  env FILES, PR_CREATED_AT, AUTHOR, HEAD_REF: print `codemap_gate=pass|fail|skip`; exit 1 on fail (code PR after CODEMAP_CUTOFF, no codemap change)
   LADDER (v2, per call): light = OpenCode Go deepseek-v4.1-flash -> glm-5.4; a flash call > 60 s flips this chunk's later rounds and all later chunks
          to Claude Sonnet (effort medium). Heavy picks ONE pool per run from the PR number + head SHA (3/4 oauth = `claude -p` with
          CLAUDE_CODE_OAUTH_TOKEN; 1/4 apikey = raw Messages fetch with ANTHROPIC_API_KEY) and falls back to the other pool once on
          401/403/429 or a missing secret; then it fails like any other rung. A rung without its key is skipped with a log line.
          First turn = CODEMAP.md + codemap pages + diff, no code; bank JSON diffs are sent as summaries.
   env:   OPENCODE_API_KEY  bearer key (never printed). CLAUDE_CODE_OAUTH_TOKEN (oauth pool; `claude` is installed only in the CI scour job). SCOUR_RUNG_TIMEOUT_MS (default 120000). SCOUR_MODEL (default MODEL below), SCOUR_BASE_URL (default BASE_URL below), SCOUR_EFFORT (reasoning_effort, default EFFORT below), SCOUR_MAX_TOKENS (OpenCode output budget, default MAX_TOKENS below; a 4xx that names a lower max_tokens cap is retried once at that cap), SCOUR_HEAVY=off (primary rung only: no slow->heavy switch, no GLM fallback, no heavy rung; unset = default ladder),
          SCOUR_CHUNK_CHARS (default 30000 of diff per call), SCOUR_MAX_CHUNKS (default 30; more = red STOPPED naming the pieces needed and the limit),
          SCOUR_CACHE_DIR (default <os.tmpdir()>/blast-scour-cache): what was read (one file per unit, by content), items-pr-<N>.jsonl = the last
          run's items, spent = cents of this run. SCOUR_PUSHED_AT + SCOUR_QUIET_MIN (default 0): wait before a later review of the same PR.
          SCOUR_CACHES_JSON (CI only): the Actions caches list, for the 24 h spend; the caps are CAP_* below.
          PR_NUMBER, HEAD_SHA (the PR head, for the override), LABELS (newline list of the PR's labels), GITHUB_OUTPUT.

   Item (one JSONL line): { id: sha1(file|anchor|kind), file, anchor, kind: token|literal|js-read|layout-math|assert|mover, cause,
   source: script|llm, cause_files, cause_hash, scoured_sha, status: open|remedied|false-positive|ask-user, reason, by, ts,
   hits: [{ line, snippet, why }] }.  Other line kinds: the meta line { meta: "blast-scour", scoured_sha, base_sha, ts, model, pr }
   and the override line { override: "scour-unavailable", head_sha, ts, by }.
   REOPEN rule ("anchor's code changed"): an item whose CAUSE changed reopens (cause_hash): a script item when its token's old -> new values
   differ, an LLM item when the PR's diff of its cause file is another one than when it was marked. The item's own file does not count: editing it to
   fix the item does NOT reopen it (that would loop). A mover item's cause is the text of its functions (or CSS rule body): unchanged = it stays
   marked. Script items no script scan finds any more are dropped; LLM items carry.
   OVERRIDE (option A, Tony Nov 28): no TOTP in CI. Tony types his OTP in chat, a brain hook verifies it, the orc adds the label
   `scour-ok-tony`. The scour-unavailable path passes only if that label is present AND the override line's head_sha is this PR's
   head (or a commit whose code tree differs only under .blast/) AND its ts is at most 30 min before the run.
   Directive 23: a gate script, not a regression test; its tests are --self-test and tests/blast-scour.test.mjs. */
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
// Tony's key is an OpenCode GO subscription (brain scripts/ow row dsf = DeepSeek flash). The pay-as-you-go Zen path
// (https://opencode.ai/inference/openai/v1) answers 402 "Insufficient balance" for that key: never default to it.
const MODEL = "deepseek-v4.1-flash";   // Go model id of `ow dsf`; override with SCOUR_MODEL
const BASE_URL = "https://opencode.ai/inference/go/v1";   // Go chat-completions base (usage: <base>/usage); override with SCOUR_BASE_URL
const EFFORT = "high";   // reasoning_effort (ow uses max for dsf, high for --high); override with SCOUR_EFFORT
// Output budget of an OpenCode call (Tony Dec 17: "300k budget, run thru opencode"; TQ-4B3302 / TQ-627743). Effort max with the old 32000 cap
// spent the whole cap on reasoning and returned an empty reply: fix the cap, never the effort. Override with SCOUR_MAX_TOKENS.
export const MAX_TOKENS = 300000;
// v2 ladder (Tony 2026-12-07, spec "v2 decisions"): light = OpenCode Go DeepSeek -> OpenCode Go GLM;
// heavy = Claude Sonnet once a DeepSeek call took > SLOW_MS (that chunk's later rounds and every later chunk). Heavy is a weighted
// pick between the subscription (oauth) and the raw API key (apikey), rolled once per run; the other pool is tried once on auth failure.
const GLM_MODEL = "glm-5.4";   // OpenCode Go (live /models 2026-12-07); glm-5.3-flash is gone
const HEAVY_MODEL = "claude-sonnet-5-5";   // Anthropic Messages API, output_config.effort medium
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const OAUTH_ENV = "CLAUDE_CODE_OAUTH_TOKEN";
const POOL_WEIGHTS = { oauth: 3, apikey: 1 };   // 3/4 subscription, 1/4 API key
const SLOW_MS = 60000;   // a DeepSeek call slower than this flips the run to the heavy rung
const OVERRIDE_LABEL = "scour-ok-tony";
// CODEMAP gate (spec v2): a code PR (client/**, server/**/*.py, tools/**) with no CODEMAP.md / codemap/** change is red, only for PRs
// created after this instant. GUESS: set to the gate's merge time when it merges (the orc edits this const).
export const CODEMAP_CUTOFF = "2026-12-08T00:00:00Z";
const OVERRIDE_MAX_MIN = 30;
const KINDS = ["token", "literal", "js-read", "layout-math", "assert"];
const STATUSES = ["open", "remedied", "false-positive", "ask-user"];
// TQ-E9D792: the error always names the fallback.
export const UNAVAILABLE = "scour unavailable: fallback = manual box-seat r1/r2/r3 DeepSeek scour, then Tony's scour-ok-tony tag";

const KEY_ENVS = ["OPENCODE_API_KEY", "ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN"];
export function scrubError(e, fallback = "unknown error", extra = []) {
  const raw = typeof e === "string" ? e : (e && e.message != null ? String(e.message) : (e == null ? "" : String(e)));
  const keys = [...KEY_ENVS.map(k => process.env[k]), ...(Array.isArray(extra) ? extra : [extra])]
    .filter(k => typeof k === "string" && k).sort((a, b) => b.length - a.length);
  let s = raw;
  for (const k of keys) s = s.split(k).join("***");
  s = s.replace(/\bBearer\s+\S{8,}/gi, "Bearer ***").replace(/(?<![A-Za-z0-9_-])sk-[A-Za-z0-9._~+/=-]+/g, "sk-***");
  return s.trim() ? s : fallback;
}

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

// CODEMAP gate (spec v2): a code PR with no CODEMAP.md / codemap/** change is red, only for PRs created after `cutoff`.
const GATE_CODE = /^(client\/|tools\/)|^server\/.*\.py$/;
export function codemapGate({ files, createdAt, author = "", headRef = "", cutoff = CODEMAP_CUTOFF }) {
  if (/^dependabot/.test(author) || /^dependabot\//.test(headRef)) return { state: "skip", reason: "dependabot PR" };
  const t = Date.parse(createdAt || "");
  if (!(t > 0)) return { state: "skip", reason: "PR created_at unknown: gate not applied" };
  if (t <= Date.parse(cutoff)) return { state: "skip", reason: `PR created ${createdAt}, not after the gate cutoff ${cutoff}` };
  const code = files.filter(f => GATE_CODE.test(f));
  if (!code.length) return { state: "pass", reason: "diff touches no client/** server/**/*.py tools/** file" };
  if (files.some(f => f === "CODEMAP.md" || f.startsWith("codemap/"))) return { state: "pass", reason: "code change comes with a codemap change" };
  return { state: "fail", reason: `${code.length} code file(s) (e.g. ${code[0]}) and no CODEMAP.md / codemap/** change: add or fix the codemap row(s)` };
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

/* == §movers == code that moves or orders nodes must name every child kind of its container (TQ-5765EE, TQ-74D90F; pure, no model) ==
   #923: clKey gave five kinds a key and "anything else" 0; .cl-starters lived in the same list and got the opener's key.
   SEEDS one script item (kind "mover") per child kind that lives in the container and is not named by the moving code. A "mover" is a
   function with a changed line that (a) is a key ladder (2+ classList.contains / matches tests, 2+ numeric returns) or (b) moves nodes
   AND reads the container's .children / .childNodes or sorts an element list; the ladder and its movers are one group. NAMED = words in
   the group's string literals. CONTAINER = the move's receiver, followed to a querySelector / getElementById (also through arguments of
   callers in the same file). LIVES = `<container> > .kind` (same file, css of the folder), `:scope > .kind` on it, markup in the file's
   strings, className of a node the file puts into it. CSS: a changed `order` / `*-reverse` / `grid-template-areas` / `dense` rule.
   LIMITS: one file (+ folder css) only; a plain prepend / before / append with no look at the children is not asked about; a new kind
   added to an old container with no mover change is not seen; a receiver like x.parentElement is not followed; no real parser. */
const MOVER_SKIP = /(^|\/)(tests|tools|archive|vendor|node_modules|labs)\/|\.min\.js$/;
const MOVE_CALL = /\.\s*(insertBefore|prepend|appendChild|append|before|after|replaceChildren|insertAdjacentElement)\s*\(/g;
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const lineOf = (text, i) => text.slice(0, i).split("\n").length;

// Same-length copies of a JS source: nc = comments blanked; code = comments, string text and regex text blanked. strs = [{ at, text }].
export function jsMask(src) {
  const nc = src.split(""), code = src.split(""), strs = [], tpl = [];
  const blank = (arr, a, b) => { for (let k = a; k < b; k++) if (arr[k] !== "\n") arr[k] = " "; };
  let i = 0, depth = 0, prev = "";
  const template = (from) => {   // from = first char of template text; stops after ` or at ${
    let k = from; while (k < src.length && src[k] !== "`" && !(src[k] === "$" && src[k + 1] === "{")) k += src[k] === "\\" ? 2 : 1;
    strs.push({ at: from, text: src.slice(from, k) }); blank(code, from, k);
    if (src[k] === "$") { tpl.push(depth++); prev = "{"; return k + 2; }
    prev = "a"; return k + 1;
  };
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === "/" && (d === "/" || d === "*")) { let e = d === "/" ? src.indexOf("\n", i) : src.indexOf("*/", i + 2); e = e < 0 ? src.length : e + (d === "*" ? 2 : 0); blank(nc, i, e); blank(code, i, e); i = e; continue; }
    if (c === "\"" || c === "'") { let k = i + 1; while (k < src.length && src[k] !== c && src[k] !== "\n") k += src[k] === "\\" ? 2 : 1; strs.push({ at: i + 1, text: src.slice(i + 1, k) }); blank(code, i + 1, k); i = k + 1; prev = "a"; continue; }
    if (c === "`") { i = template(i + 1); continue; }
    if (c === "/" && (!prev || "(,=:[!&|?{};+-*%<>~^".includes(prev) || /\b(return|typeof|case)\s*$/.test(src.slice(Math.max(0, i - 8), i)))) {
      let k = i + 1, set = false; while (k < src.length && src[k] !== "\n" && (set || src[k] !== "/")) { if (src[k] === "\\") k++; else if (src[k] === "[") set = true; else if (src[k] === "]") set = false; k++; }
      blank(code, i + 1, k); i = k + 1; prev = "a"; continue;
    }
    if (c === "{") depth++;
    if (c === "}") { depth--; if (tpl.length && tpl[tpl.length - 1] === depth) { tpl.pop(); i = template(i + 1); continue; } }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return { nc: nc.join(""), code: code.join(""), strs };
}

// Named functions of a masked source: [{ name, from, to, params }]. Unnamed callbacks belong to the function around them.
export function jsFunctions(code) {
  const out = [], stack = [], params = (p) => p.split(",").map(x => x.trim().replace(/\s*=.*$/s, "")).filter(Boolean);
  const HEAD = [/\bfunction\s*\*?\s*([\w$]+)\s*\(((?:[^()]|\([^()]*\))*)\)\s*$/, /([\w$]+)\s*[=:]\s*(?:async\s+)?(?:function\s*)?\(((?:[^()]|\([^()]*\))*)\)\s*(?:=>)?\s*$/, /([\w$]+)\s*[=:]\s*(?:async\s+)?([\w$]+)\s*=>\s*$/, /(?:^|[\n{},;])\s*(?:async\s+|static\s+)?([\w$]+)\s*\(([^()]*)\)\s*$/];
  for (let i = 0; i < code.length; i++) {
    if (code[i] === "{") stack.push(i);
    else if (code[i] === "}" && stack.length) {
      const open = stack.pop(), start = Math.max(0, open - 300), before = code.slice(start, open);
      for (const re of HEAD) { const m = re.exec(before); if (m && !/^(if|for|while|switch|catch)$/.test(m[1])) { out.push({ name: m[1], from: start + m.index, to: i + 1, params: params(m[2]) }); break; } }
    }
  }
  for (const m of code.matchAll(/\b(?:const|let)\s+([\w$]+)\s*=\s*(?:async\s+)?(?:\(([^()]*)\)|([\w$]+))\s*=>(?!\s*\{)/g)) {   // one-expression arrow
    let k = m.index + m[0].length, d = 0;
    for (; k < code.length; k++) { const c = code[k]; if ("([{".includes(c)) d++; else if (")]}".includes(c)) d--; if (d < 0 || (!d && (c === ";" || c === "\n"))) break; }
    out.push({ name: m[1], from: m.index, to: k, params: params(m[2] ?? m[3]) });
  }
  return out.sort((a, b) => a.from - b.from);
}

// The element a selector string lands on: "#id" or ".firstClass" of its last part.
const keyOfSelector = (sel) => { const last = sel.replace(/\([^()]*\)|\[[^\]]*\]/g, "").split(/\s*[>+~]\s*|\s+/).filter(Boolean).pop() || ""; return (/#[\w-]+/.exec(last) || /\.[A-Za-z_][\w-]*/.exec(last) || [""])[0]; };

function jsModel(src) {
  const m = jsMask(src), fns = jsFunctions(m.code);
  const inner = (i) => fns.filter(f => f.from <= i && i < f.to).sort((a, b) => b.from - a.from)[0] || null;
  const own = (f, text) => fns.filter(g => g !== f && g.from > f.from && g.to <= f.to).reduce((t, g) => t.slice(0, g.from - f.from) + t.slice(g.from - f.from, g.to - f.from).replace(/[^\n]/g, " ") + t.slice(g.to - f.from), text.slice(f.from, f.to));
  const callers = (f) => fns.filter(g => g !== f && new RegExp(`(?<![\\w$.])${reEsc(f.name)}(?![\\w$])`).test(own(g, m.code)));
  const queryIn = (expr) => { const q = [...expr.matchAll(/(?:querySelector|closest|\$|getElementById)\s*\(\s*(["'`])((?:(?!\1).)*)\1\s*\)(?!\s*\??\.(?:parent|first|last|next|previous|children))/g)].pop(); return q ? (/getElementById/.test(q[0]) ? "#" + q[2] : keyOfSelector(q[2])) : ""; };
  // which container(s) the variable `name` holds inside function f ("" = module level)
  const resolve = (f, name, depth = 0) => {
    const out = new Set(), at = new RegExp(`(?<![\\w$.])${reEsc(name)}\\s*=(?![=>])\\s*`, "g");
    const scopes = fns.filter(g => f && g.from <= f.from && f.to <= g.to).sort((a, b) => b.from - a.from);
    for (const g of [...scopes, null]) {
      if (g && g.params.includes(name)) {
        if (depth < 2) for (const c of callers(g)) for (const call of own(c, m.nc).matchAll(new RegExp(`(?<![\\w$.])${reEsc(g.name)}\\s*\\(((?:[^()]|\\((?:[^()]|\\([^()]*\\))*\\))*)\\)`, "g"))) {
          const arg = (call[1].split(",")[g.params.indexOf(name)] || "").trim();
          if (/^[\w$]+$/.test(arg)) for (const k of resolve(c, arg, depth + 1)) out.add(k); else if (queryIn(arg)) out.add(queryIn(arg));
        }
        return out;
      }
      const text = g ? m.nc.slice(g.from, g.to) : m.nc;
      for (const a of text.matchAll(at)) { if (!g && inner(a.index)) continue; const k = queryIn(text.slice(a.index + a[0].length).split(/;|\n|,\s*[\w$]+\s*=/)[0]); if (k) out.add(k); }
      if (out.size) return out;
    }
    return out;
  };
  // the move calls of f: { method, receiver (name or ""), keys, at }. A node made here (createElement / a string) that is appended is no move.
  const moves = (f) => {
    const code = own(f, m.code), nc = own(f, m.nc), made = new Set([...code.matchAll(/([\w$]+)\s*=\s*document\s*\.\s*create\w+/g)].map(x => x[1]));
    return [...code.matchAll(MOVE_CALL)].map(x => {
      const left = code.slice(0, x.index), receiver = (/(?<![\w$.\])])([\w$]+)\s*\??$/.exec(left) || [])[1] || "", args = nc.slice(x.index + x[0].length).split(/\)\s*(?:;|\n|$)/)[0];
      const fresh = /^(append|appendChild|prepend|replaceChildren)$/.test(x[1]) && args.split(",").every(a => /^\s*["'`]/.test(a) || made.has(a.trim()));
      const direct = receiver ? "" : queryIn(nc.slice(Math.max(0, x.index - 160), x.index).split(/[;{}\n]/).pop());
      return fresh || made.has(receiver) ? null : { method: x[1], receiver, keys: direct ? new Set([direct]) : receiver ? resolve(f, receiver) : new Set(), at: f.from + x.index };
    }).filter(Boolean);
  };
  const ladder = (f) => { const t = own(f, m.code); return (t.match(/(?:classList\s*\.\s*contains|\.\s*matches)\s*\(/g) || []).length >= 2 && (t.match(/\breturn\b[^;\n]*?(?<![\w$])(?:\d|Infinity)/g) || []).length >= 2; };
  const arranges = (f) => { const mv = moves(f); if (!mv.length) return false; const t = own(f, m.code); return /(?:\.\s*children|\.\s*childNodes|querySelectorAll\s*\([^()]*\))[\s\S]{0,160}?\.\s*(?:toS|s)ort(?:ed)?\s*\(/.test(t) || mv.some(v => v.receiver && new RegExp(`(?<![\\w$.])${reEsc(v.receiver)}\\s*\\??\\.\\s*(?:children|childNodes)\\b`).test(t)); };
  return { ...m, fns, inner, own, callers, resolve, moves, ladder, arranges };
}

// Direct child classes of the element `key` in markup written in a string of the source.
function markupKids(text, key) {
  const out = [], attr = key[0] === "#" ? `id=["']${reEsc(key.slice(1))}["']` : `class=["'](?:[^"']*\\s)?${reEsc(key.slice(1))}(?=[\\s"'])`;
  for (const m of text.matchAll(new RegExp(`<[a-z][\\w-]*\\s[^<>]*?${attr}[^<>]*>`, "g"))) {
    let depth = 0;
    for (const t of text.slice(m.index + m[0].length, m.index + 4000).matchAll(/<(\/?)([a-z][\w-]*)([^<>]*?)(\/?)>/g)) {
      if (t[1]) { if (!depth) break; depth--; continue; }
      const c = /class=["']([A-Za-z_][\w-]*)/.exec(t[3]); if (!depth && c) out.push(c[1]);
      if (!t[4] && !/^(input|br|img|hr|meta|link|source|wbr|path|circle|rect|line)$/.test(t[2])) depth++;
    }
  }
  return out;
}

const childSel = (key) => new RegExp(`${reEsc(key)}(?![\\w-])(?:[.:\\[][^\\s>,{"'\`]*)*\\s*>\\s*\\.([A-Za-z_][\\w-]*)`, "g");

// Child kinds that live in the container `key`.
export function kidsOf(key, { model = null, css = [] }) {
  const out = new Set(), add = (re, text) => { for (const x of text.matchAll(re)) out.add(x[1]); };
  for (const c of css) add(childSel(key), c);
  if (!model) return out;
  add(childSel(key), model.nc);
  for (const k of markupKids(model.nc, key)) out.add(k);
  const holds = (f, v) => model.resolve(f, v).has(key);
  for (const x of model.nc.matchAll(/(?<![\w$.])([\w$]+)\s*\??\.\s*querySelector(?:All)?\s*\(\s*["'`]:scope\s*>\s*\.([A-Za-z_][\w-]*)/g)) if (holds(model.inner(x.index), x[1])) out.add(x[2]);
  const movers = new Set(model.fns.filter(model.arranges).map(f => f.name));
  for (const x of model.nc.matchAll(/(?<![\w$.])([\w$]+)\.className\s*=\s*["'`]([A-Za-z_][\w-]*)/g)) {
    const f = model.inner(x.index); if (!f || out.has(x[2])) continue;
    const text = model.own(f, model.code), v = reEsc(x[1]);
    const puts = [...text.matchAll(new RegExp(`(?<![\\w$.])([\\w$]+)\\s*\\??\\.\\s*(?:append|appendChild|prepend|insertBefore|replaceChildren)\\s*\\([^;\\n]*?(?<![\\w$.])${v}(?![\\w$.])`, "g")), ...[...text.matchAll(new RegExp(`(?<![\\w$.])([\\w$]+)\\s*\\(\\s*([\\w$]+)\\s*,\\s*${v}(?![\\w$.])`, "g"))].filter(y => movers.has(y[1])).map(y => [y[0], y[2]])];
    if (puts.some(y => holds(f, y[1]))) out.add(x[2]);
  }
  return out;
}

// New-file line numbers a diff adds, plus the line a removal stands at. -> Map(file -> Set)
export function changedLines(diff) {
  const out = new Map();
  for (const raw of (diff || "").split(/^(?=diff --git )/m).filter(Boolean)) {
    const [head, ...hunks] = raw.split(/^(?=@@ )/m); if (/^deleted file /m.test(head)) continue;
    const { newPath } = diffPaths(head), set = new Set();
    for (const h of hunks) {
      let n = +(/^@@ -\S+ \+(\d+)/.exec(h)?.[1] || 0);
      for (const l of h.split("\n").slice(1)) { if (l[0] === "+") set.add(n++); else if (l[0] === "-") set.add(n); else if (l[0] === " ") n++; }
    }
    out.set(newPath, set);
  }
  return out;
}

function moverItem({ file, anchor, container, kid, fingerprint, hit, sha }) {
  return { id: itemId(file, `${anchor}|${container}|${kid}`, "mover"), file, anchor, kind: "mover", cause: `moves children of ${container}; child kind .${kid} is not named: what key or place does it get?`,
    source: "script", cause_files: [file], cause_hash: hash8(fingerprint), scoured_sha: sha, status: "open", reason: "", by: "", ts: "", hits: [hit] };
}

function jsMovers({ file, src, lines, css, sha }) {
  const model = jsModel(src), { fns, own, callers, moves, ladder, arranges } = model, at = [0];
  for (let i = src.indexOf("\n"); i >= 0; i = src.indexOf("\n", i + 1)) at.push(i + 1);
  const changed = new Set([...lines].map(n => { const a = at[n - 1]; if (a === undefined) return null; const t = src.slice(a, at[n] ?? src.length); return model.inner(a + t.length - t.trimStart().length); }).filter(Boolean));
  const groups = new Map();
  for (const f of changed) {
    const keys = ladder(f) ? [f] : fns.filter(k => ladder(k) && callers(k).includes(f));
    if (!keys.length && !arranges(f)) continue;
    const head = keys[0] || f, movers = keys.length ? callers(head).filter(g => moves(g).length) : [f];
    groups.set(head.name, { head, fns: [...new Set([...keys, head, ...movers])], movers });
  }
  const out = [];
  for (const [anchor, g] of groups) {
    const named = new Set(g.fns.flatMap(f => model.strs.filter(s => s.at >= f.from && s.at < f.to).flatMap(s => s.text.match(/[A-Za-z_][\w-]*/g) || [])));
    const seen = new Map();
    for (const f of g.movers) for (const v of moves(f)) for (const k of v.keys) if (!seen.has(k)) seen.set(k, v);
    const fingerprint = g.fns.map(f => src.slice(f.from, f.to)).join("\n");
    for (const [container, v] of seen) for (const kid of [...kidsOf(container, { model, css })].filter(k => !named.has(k)).sort()) {
      const line = lineOf(src, v.at);
      out.push(moverItem({ file, anchor, container, kid, fingerprint, sha, hit: { line, snippet: src.split("\n")[line - 1].trim().slice(0, 200), why: `${v.method} into ${container}` } }));
    }
  }
  return out;
}

// CSS rules (also inside @media): [{ sel, body, from, to }], comments blanked.
function cssRules(src) {
  const s = src.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " ")), out = [];
  for (const m of s.matchAll(/([^{};]+)\{([^{}]*)\}/g)) out.push({ sel: m[1].trim(), body: m[2], from: lineOf(s, m.index + m[1].length - m[1].trimStart().length), to: lineOf(s, m.index + m[0].length) });
  return out;
}
const CSS_MOVE = /(?<![\w-])(order\s*:|flex-(?:direction|flow)\s*:[^;]*-reverse|grid-template-areas\s*:|grid-auto-flow\s*:[^;]*dense)/;

// One item per container and kind; the anchor is the container, its cause the bodies of every ordering rule on it in the file.
function cssMovers({ file, src, lines, css, model, sha }) {
  const text = src.split("\n"), all = css.flatMap(cssRules), groups = new Map();
  for (const r of cssRules(src)) {
    const what = CSS_MOVE.exec(r.body)?.[1]; if (!what) continue;
    const order = what.startsWith("order"), line = [...lines].sort((a, b) => a - b).find(n => n >= r.from && n <= r.to && CSS_MOVE.test(text[n - 1] || ""));
    for (const sel of r.sel.split(/,(?![^()]*\))/).map(x => x.trim())) {
      const parts = sel.split(/\s*>\s*/), container = order ? (parts.length > 1 ? keyOfSelector(parts.slice(0, -1).join(" > ")) : "") : keyOfSelector(sel);
      if (!container) continue;
      const g = groups.get(container) || { bodies: [], order: false, area: false, hit: null };
      g.bodies.push(`${sel}{${r.body.trim()}}`);
      if (order) g.order = true; if (what.startsWith("grid-template")) g.area = true;
      if (line) g.hit ||= { line, snippet: text[line - 1].trim().slice(0, 200), why: `css ${what.replace(/\s*:.*/, "")} on ${sel}` };
      groups.set(container, g);
    }
  }
  const out = [], classes = (sel) => sel.match(/(?<=\.)[A-Za-z_][\w-]*/g) || [];
  for (const [container, g] of groups) {
    if (!g.hit) continue;   // no changed line in any ordering rule of this container
    const named = new Set(all.flatMap(x => (g.order && /(?<![\w-])order\s*:/.test(x.body) && x.sel.includes(container)) || (g.area && /(?<![\w-])grid-area\s*:/.test(x.body)) ? classes(x.sel) : []));
    for (const kid of [...kidsOf(container, { model, css })].filter(k => !named.has(k)).sort())
      out.push(moverItem({ file, anchor: container, container, kid, fingerprint: g.bodies.join("\n"), sha, hit: g.hit }));
  }
  return out;
}

export function moverSeeds({ diff, readFile, fileList, sha = "" }) {
  const out = new Map(), dir = (f) => path.posix.dirname(f), read = (f) => readFile(f) || "";
  for (const [file, lines] of changedLines(diff)) {
    const js = /\.(m|c)?js$/.test(file), isCss = /\.css$/.test(file);
    if ((!js && !isCss) || MOVER_SKIP.test(file) || !lines.size) continue;
    const src = read(file), mates = (re) => (fileList || []).filter(f => dir(f) === dir(file) && re.test(f)).map(read);
    const found = js ? jsMovers({ file, src, lines, css: mates(/\.css$/), sha })
      : cssMovers({ file, src, lines, css: mates(/\.css$/), model: jsModel(mates(/\.(m|c)?js$/).join("\n;\n")), sha });
    for (const i of found) out.set(i.id, i);
  }
  return [...out.values()];
}

/* == §merge == carry statuses, reopen on a changed cause (pure) == */

// existing: items on file; seeds: fresh script items (full recompute); llm: the items of every piece read so far.
// causeHash(file): fingerprint of that file's diff in this PR ("" = not in the PR). A marked LLM item remembers the fingerprint it was marked
// under and reopens when it is another one now, so no sha is needed: a rebase, a marks commit or a lost cache changes nothing. Returns { items, notes }.
export function mergeItems({ existing, seeds, llm, causeHash = () => "", sha }) {
  const notes = [], prev = new Map(existing.map(i => [i.id, i])), out = new Map();
  const hashOf = (it) => (it.source === "script" ? it.cause_hash : (it.cause_files || []).filter(f => f !== it.file).map(causeHash).filter(Boolean).join("+"));
  const reopen = (it, why) => { notes.push(`reopened ${it.file} ${it.anchor}: ${why}`); return { ...it, status: "open", prev_status: it.status, prev_reason: it.reason || "", reason: "", by: "", ts: "" }; };
  const carry = (fresh, old) => {   // fresh = new data, old = stored status
    const now = hashOf(fresh), it = { ...fresh, scoured_sha: old.scoured_sha || fresh.scoured_sha, status: old.status, reason: old.reason || "", by: old.by || "", ts: old.ts || "", cause_hash: now || old.cause_hash || "" };
    return old.status !== "open" && old.cause_hash && now && old.cause_hash !== now ? reopen(it, "its cause changed") : it;
  };
  for (const s of seeds) out.set(s.id, prev.has(s.id) ? carry({ ...s, scoured_sha: sha }, prev.get(s.id)) : s);
  for (const l of llm) {
    if (out.has(l.id)) continue;
    out.set(l.id, prev.has(l.id) ? carry({ ...prev.get(l.id), hits: l.hits.length ? l.hits : prev.get(l.id).hits }, prev.get(l.id)) : { ...l, cause_hash: hashOf(l) });
  }
  for (const [id, old] of prev) {   // not re-found: script items are dropped (the token scan is a full recompute), LLM items carry
    if (out.has(id) || old.source === "script") { if (!out.has(id)) notes.push(`dropped ${old.file} ${old.anchor}: the script scan no longer finds it`); continue; }
    out.set(id, carry(old, old));
  }
  return { items: [...out.values()], notes };
}

/* == §budget == when to pay, and when to stop (pure) == */

// ms to wait before the first paid call: until `quietMin` after the push, never longer than that. Unknown push time = the full wait.
export function quietMs({ pushedAt, quietMin, now }) {
  const q = Math.max(0, +quietMin || 0) * 6e4, t = Date.parse(pushedAt || "");
  return t > 0 ? Math.min(q, Math.max(0, t + q - now)) : q;
}

// DeepSeek V4.1 Flash list price, $ per 1M tokens, double on weekdays 01-04 and 06-10 UTC (api-docs.deepseek.com/quick_start/pricing).
const PRICE = { miss: 0.15, hit: 0.003, out: 0.60 };
export const CAP_PR = 3, CAP_REPO = 15, CAP_WEEK_PCT = 99;   // $ per PR and per repo in 24 h, % of the plan's week. Here, not in the workflow: a PR runs main's copy, so it cannot raise its own cap.
// Tony, Dec 31 2026 18:10 PST: new key for Actions; 3 and 15 are only a brake for a loop, not a saving.
export function callCost({ usage, secs = 0, at }) {   // no usage (cut, timed out) = what the model can have written in that time (measured Dec 20-22: ~125 tokens/s)
  const d = new Date(at), h = d.getUTCHours(), peak = d.getUTCDay() % 6 !== 0 && ((h >= 1 && h < 4) || (h >= 6 && h < 10)) ? 2 : 1;
  const u = usage || { prompt_tokens: 20000, completion_tokens: secs * 125 }, hit = u.prompt_cache_hit_tokens ?? u.prompt_tokens_details?.cached_tokens ?? 0;
  return peak * (((u.prompt_tokens || 0) - hit) * PRICE.miss + hit * PRICE.hit + (u.completion_tokens || 0) * PRICE.out) / 1e6;
}

// The spend counter lives in the NAMES of the Actions cache entries this gate saves ("blast-scour-v2-<pr>-<run>-<attempt>-c<cents>"): GitHub holds
// them per repo, so a rebase, a cancelled run or a PR's lost cache does not reset it. json = the caches API reply; null when it cannot be read.
export function spentToday({ json, pr, now }) {
  let list; try { list = JSON.parse(json).actions_caches; } catch { return null; }
  if (!Array.isArray(list)) return null;
  const out = { pr: 0, repo: 0 };
  for (const c of list) {
    const m = /^blast-scour-v2-(\d+)-\d+-\d+-c(\d+)$/.exec(c.key || "");
    if (!m || !(now - Date.parse(c.created_at) < 864e5)) continue;
    out.repo += m[2] / 100; if (m[1] === String(pr)) out.pr += m[2] / 100;
  }
  return out;
}

// The usage page: {"usage":{"weekly":{"status":"ok","percent":12}}}. Another shape or status = null (cannot see it), never 0.
export function weekPctOf(j) { const w = j?.usage?.weekly; return w?.status === "ok" && typeof w.percent === "number" && w.percent >= 0 ? w.percent : null; }

const usd = (n) => "$" + n.toFixed(2);

// What the run did cost, shown at the end of every run. spent: { pr, repo } in $ of earlier runs, null = the counter was not read (never shown as 0).
export function costLine({ spent, run }) {
  const day = spent ? `this PR ${usd(spent.pr + run)} in 24 h, all PRs ${usd(spent.repo + run)} in 24 h` : "24 h sum unknown";
  return `review cost: this run ${usd(run)}, ${day}; limits ${usd(CAP_PR)} and ${usd(CAP_REPO)}; price per million tokens $${PRICE.miss} in, $${PRICE.hit} cached, $${PRICE.out} out`;
}

// "" = go on, else the reason to stop. spent: { pr, repo } in $ or null; run: $ of this run; weekPct: % of the plan's week used, or null.
export function fuse({ spent, run, weekPct = null }) {
  if (weekPct !== null && weekPct >= CAP_WEEK_PCT) return `the plan's week is ${Math.round(weekPct)}% used (stop at ${CAP_WEEK_PCT}%)`;
  if (!spent) return weekPct === null ? "neither the 24 h spend nor the plan's usage can be read" : run >= CAP_PR ? `this run spent ${usd(run)} (cap ${usd(CAP_PR)})` : "";
  if (spent.pr + run >= CAP_PR) return `this PR spent ${usd(spent.pr + run)} in 24 h (cap ${usd(CAP_PR)})`;
  if (spent.repo + run >= CAP_REPO) return `all PRs spent ${usd(spent.repo + run)} in 24 h (cap ${usd(CAP_REPO)})`;
  return "";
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

// The compact table above truncates columns; print every full JSONL item after it so a reviewer can read/mark from the job log.
export function findingsBlock(items) {
  const rows = [...items].sort((a, b) => a.file.localeCompare(b.file) || a.anchor.localeCompare(b.anchor) || String(a.kind).localeCompare(String(b.kind)));
  return [
    "----- BEGIN BLAST-SCOUR FINDINGS (full JSONL) -----",
    ...rows.map(i => JSON.stringify(i)),
    "----- END BLAST-SCOUR FINDINGS (full JSONL) -----",
  ].join("\n");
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

/* == §units == diff -> small units with a content key, packed into calls (pure) == */

const UNIT = 2000;
const GIT_ESC = { a: 7, b: 8, f: 12, n: 10, r: 13, t: 9, v: 11, "\\": 92, "\"": 34 }, badHead = line => { throw new Error("unreadable diff header: " + line); }, quoteEnd = (s, line) => { if (s[0] !== "\"") badHead(line); for (let i = 1; i < s.length; i++) { if (s[i] === "\\") i++; else if (s[i] === "\"") return i + 1; } badHead(line); };
function unquoteGitPath(tok, line) {
  if (!tok.startsWith("\"")) return tok;
  if (tok.length < 2 || !tok.endsWith("\"")) badHead(line);
  const b = [], hi = Object.prototype.hasOwnProperty;
  for (let i = 1; i < tok.length - 1; i++) {
    if (tok[i] !== "\\") { const ch = String.fromCodePoint(tok.codePointAt(i)); b.push(...Buffer.from(ch, "utf8")); i += ch.length - 1; continue; }
    const n = tok[++i];
    if (/[0-7]/.test(n || "")) { const o = n + tok[++i] + tok[++i]; if (!/^[0-7]{3}$/.test(o) || parseInt(o, 8) > 255) badHead(line); b.push(parseInt(o, 8)); }
    else if (hi.call(GIT_ESC, n)) b.push(GIT_ESC[n]); else badHead(line);
  }
  return Buffer.from(b).toString("utf8");
}
function diffPaths(head) {
  const line = head.split("\n")[0], rf = /^rename from (.*)$/m.exec(head), rt = /^rename to (.*)$/m.exec(head); if (!line.startsWith("diff --git ")) badHead(line);
  if (rf || rt) { if (!rf || !rt) badHead(line); return { oldPath: unquoteGitPath(rf[1], line), newPath: unquoteGitPath(rt[1], line) }; }
  const after = line.slice(11); let toks;
  if (after.startsWith("\"")) { const e = quoteEnd(after, line); if (after[e] !== " ") badHead(line); const rest = after.slice(e + 1); if (!rest.startsWith("\"") || quoteEnd(rest, line) !== rest.length) badHead(line); toks = [after.slice(0, e), rest]; }
  else { const sp = [...after.matchAll(/ b\//g)].map(m => [after.slice(0, m.index), after.slice(m.index + 1)]).filter(([l, r]) => l.startsWith("a/") && r.startsWith("b/") && l.slice(2) === r.slice(2)); if (sp.length !== 1) badHead(line); toks = sp[0]; }
  const strip = (tok, pre) => { const p = unquoteGitPath(tok, line); if (!p.startsWith(pre) || p.length === 2) badHead(line); return p.slice(2); };
  return { oldPath: strip(toks[0], "a/"), newPath: strip(toks[1], "b/") };
}
const unitPaths = u => [...new Set([u && u.file, u && u.oldFile, u && u.newFile].filter(Boolean))];
export function storeItemsForUnit(unit, pack, items) { const mine = new Set(unitPaths(unit)), any = new Set((pack || []).flatMap(unitPaths)); return (items || []).filter(it => it && (!it.cause_file || mine.has(it.cause_file) || !any.has(it.cause_file))); }
const rawHashOf = (block) => {
  const binary = /^(?:Binary files .* differ|GIT binary patch)$/m.test(block), idx = /^index ([0-9a-f]+)\.\.([0-9a-f]+)(?: .*)?$/m.exec(block);
  const blob = binary && idx ? (/^0+$/.test(idx[2]) ? idx[1] : idx[2]) : null;
  return sha1(block.split("\n").flatMap(l => /^index /.test(l) ? (blob ? [`index ${blob}`] : []) : /^@@ -\S+ \+\S+ @@/.test(l) ? [l.replace(/^@@ -\S+ \+\S+ @@/, "@@")] : [l]).join("\n"));
};
// One unit = one hunk. A hunk over UNIT chars (a new file) is split at lines picked by their own text, so an edit near the top does not move the
// later cuts; nothing is ever dropped. -> [{ file, oldFile, newFile, head, at, body }], body = the text without the @@ line.
export function unitsOf(diff, max = 8000, show = (b) => b) {
  if (typeof max === "function") { show = max; max = 8000; }
  const out = [];
  for (const raw of diff.split(/^(?=diff --git )/m).filter(Boolean)) {
    const f = (show || ((b) => b))(raw) ?? raw;
    const [head, ...hunks] = f.split(/^(?=@@ )/m), { oldPath, newPath } = diffPaths(raw.split(/^(?=@@ )/m)[0]), file = !isCodeFile(newPath) && isCodeFile(oldPath) ? oldPath : newPath;
    const rawHash = hunks.length ? "" : rawHashOf(raw), parts = hunks.length ? hunks : [""];
    for (const h of parts) {
      const nl = h.indexOf("\n") + 1, at = h.slice(0, nl); let cur = "";
      const push = () => { out.push({ file, oldFile: oldPath, newFile: newPath, head, at, body: cur, ...(rawHash ? { rawHash } : {}) }); cur = ""; };
      for (let l of h.slice(nl).split(/(?<=\n)/)) {
        while (l.length > max) { if (cur) push(); cur = l.slice(0, max); push(); l = l[0] + l.slice(max); }
        if (cur && cur.length + l.length > max) push();
        cur += l;
        if (cur.length >= UNIT && parseInt(sha1(l).slice(0, 2), 16) < 32) push();
      }
      if (cur || !hunks.length) push();
    }
  }
  return out;
}

// Units -> calls of up to `max` chars; a file's header is written once per call. A unit whose call already failed goes alone.
export function packUnits(units, max) {
  const packs = []; let cur = [], len = 0;
  for (const u of units) {
    const n = u.body.length + u.at.length + (cur.length && cur[cur.length - 1].file === u.file ? 0 : u.head.length);
    if (cur.length && (len + n > max || u.fails || cur[0].fails)) { packs.push(cur); cur = []; len = 0; }
    cur.push(u); len += cur.length === 1 ? u.body.length + u.at.length + u.head.length : n;
  }
  if (cur.length) packs.push(cur);
  return packs;
}
// Docs only fill the room left in a call that is made anyway.
export function addFillers(packs, fillers, max) {
  for (const u of fillers) { const p = packs.find(x => !x[0].fails && packText([...x, u]).length <= max); if (p) p.push(u); }
  return packs;
}
export function packText(pack) {
  let t = "";
  pack.forEach((u, i) => { const p = pack[i - 1]; if (!p || p.file !== u.file) t += u.head; if (!p || p.file !== u.file || p.at !== u.at) t += u.at; t += u.body; });
  return t;
}

// Cut pieces: changes (one hunk = one change) whose text is not whole in `texts` = what the prompts really held. Lines are used up one by one, so a
// lost "+}" is not hidden by the "+}" of another change; a line longer than a piece may come in parts (each part repeats the +/-/space sign).
// It reads the diff on its own, not through unitsOf(), so a cut made there is seen too. -> { code, docs }, one file name per cut change.
export function cutPieces(diff, texts, show = (b) => b) {
  const have = new Map(), code = [], docs = [];
  for (const t of texts) for (const l of t.split("\n")) if (l) have.set(l, (have.get(l) || 0) + 1);
  const use = (l) => { const n = have.get(l) || 0; if (n) have.set(l, n - 1); return n > 0; };
  const sent = (line) => {
    for (let rest = line; !use(rest);) {
      let part = ""; for (const [l, n] of have) if (n && l.length > Math.max(1, part.length) && rest.startsWith(l)) part = l;
      if (!part) return false;
      use(part); rest = line[0] + rest.slice(part.length);
    }
    return true;
  };
  for (const raw of diff.split(/^(?=diff --git )/m).filter(Boolean)) {
    const { newPath } = diffPaths(raw.split(/^(?=@@ )/m)[0]);
    for (const h of show(raw).split(/^(?=@@ )/m).filter(x => x.startsWith("@@ "))) if (h.split("\n").slice(1).filter(l => l && !sent(l)).length) (/\.md$/i.test(newPath) ? docs : code).push(newPath);
  }
  return { code, docs };
}

// Names and sizes a diff text removes ("-" lines, plus the file's own name when it is deleted or renamed).
const WORD = /[A-Za-z_$][\w$-]{3,}|\d+(?:\.\d+)?(?:px|rem|em|ms|vh|vw)\b/g;
export function goneWords({ head, body, file }, headText) {
  const has = new Set((headText || "").match(WORD) || []), out = new Set();
  for (const l of body.split("\n")) if (l[0] === "-") for (const w of l.slice(1).match(WORD) || []) if (!has.has(w)) out.add(w);
  const from = /^rename from (.*)$/m.exec(head); if (from) out.add(unquoteGitPath(from[1], head.split("\n")[0]).split("/").pop()); else if (/^deleted file /m.test(head)) out.add(file.split("/").pop());
  return [...out];
}

// server/data/banks/*.json + problems.json hunks are never sent raw: a summary (codes added / removed / changed + the field names touched).
const BANK_FILE = /^diff --git a\/(server\/data\/(?:banks\/[^\s]+\.json|problems\.json)) /;
export function summarizeBankDiff(block) {
  const name = BANK_FILE.exec(block)[1], per = new Map(), listed = (a) => (a.length > 120 ? a.slice(0, 120).join(", ") + `, ... +${a.length - 120} more` : a.join(", "));
  let cur = null, plus = 0, minus = 0;
  const get = (c) => { if (!per.has(c)) per.set(c, { add: false, del: false, fields: new Set() }); return per.get(c); };
  for (const l of block.split("\n")) {
    if (/^(diff --git|index |--- |\+\+\+ |new file|deleted file)/.test(l)) continue;
    if (l.startsWith("@@")) { cur = null; continue; }
    const k = l[0]; if (k !== " " && k !== "+" && k !== "-") continue;
    const body = l.slice(1), cm = /^\s*"code"\s*:\s*"([^"]+)"/.exec(body);
    if (cm) { cur = cm[1]; const e = get(cur); if (k === "+") { e.add = true; plus++; } if (k === "-") { e.del = true; minus++; } continue; }
    if (k === " ") continue;
    if (k === "+") plus++; else minus++;
    const fm = /^\s*"([A-Za-z_][\w-]*)"\s*:/.exec(body), e = get(cur || "(before the first code in a hunk)");
    e.fields.add(fm ? fm[1] : "(list element)");
  }
  const added = [], removed = [], changed = [], fields = new Set();
  for (const [c, e] of per) {
    e.fields.forEach(f => fields.add(f));
    if (e.add && !e.del) added.push(c); else if (e.del && !e.add) removed.push(c); else changed.push(`${c}{${[...e.fields].join(",") || "code"}}`);
  }
  return `diff --git a/${name} b/${name}\n[bank summary: raw hunks omitted, +${plus}/-${minus} lines]\nadded (${added.length}): ${listed(added)}\nremoved (${removed.length}): ${listed(removed)}\nchanged (${changed.length}): ${listed(changed)}\nfield names touched: ${[...fields].join(", ")}\n`;
}
export const summarizeBanks = (diff) => diff.split(/^(?=diff --git )/m).map(b => (BANK_FILE.test(b) ? summarizeBankDiff(b) : b)).join("");
const shownBlock = (b) => (BANK_FILE.test(b) ? summarizeBankDiff(b) : b);

// File -> fingerprint of its diff in this PR, without line numbers.
const causeHashes = (diff) => { const m = new Map(); for (const u of unitsOf(diff, 8000, shownBlock)) { const fp = u.body || u.rawHash || ""; for (const f of unitPaths(u)) m.set(f, (m.get(f) || "") + fp); } return (f) => (m.has(f) ? hash8(m.get(f)) : ""); };

/* == §codemap == CODEMAP pages for the first turn, need extraction (pure) == */

// First turn carries NO code: CODEMAP.md + the codemap/*.md pages that list a changed file (or one of its dirs). files = changed paths.
export function codemapPages({ files, fileList, readFile, cap = 60000 }) {
  if (!fileList.includes("CODEMAP.md")) return "";
  const dirs = new Set(); for (const f of files) { const p = f.split("/"); for (let i = 1; i < p.length; i++) dirs.add(p.slice(0, i).join("/") + "/"); }
  const out = [`=== CODEMAP.md\n${readFile("CODEMAP.md") || ""}`];
  for (const pg of fileList.filter(f => /^codemap\/.+\.md$/.test(f) && !/glossary\.md$/.test(f))) {
    const t = readFile(pg) || "";
    if (files.some(f => t.includes("`" + f + "`")) || [...dirs].some(d => t.includes("`" + d + "`"))) out.push(`=== ${pg}\n${t}`);
  }
  const s = out.join("\n"); return s.length > cap ? s.slice(0, cap) + "\n[... codemap cut ...]" : s;
}

// A need is { file, section? "§name", lines? [a, b] } or a string "path", "path#§name", "path:10-40". Never a whole file: a bare path gets its first 60 lines (the header).
export function normNeed(x) {
  if (typeof x === "string") {
    let m = /^(.+?):(\d+)-(\d+)$/.exec(x); if (m) return { file: m[1], lines: [+m[2], +m[3]] };
    m = /^(.+?)(?:#|::)(§?.+)$/.exec(x); if (m) return { file: m[1], section: m[2] };
    return { file: x };
  }
  if (x && typeof x.file === "string") return { file: x.file, section: typeof x.section === "string" ? x.section : undefined, lines: Array.isArray(x.lines) && x.lines.length === 2 && x.lines.every(Number.isInteger) ? x.lines : undefined };
  throw new Error("need_files entry is not a path, a string or { file, section, lines }");
}
export function extractNeed(text, n, maxLines = 400) {
  const L = (text || "").split("\n"), esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (n.section) {
    const name = n.section.replace(/^§/, "").trim(), re = new RegExp("== §" + esc(name) + "(?![\\w-])"), at = L.findIndex(l => re.test(l));
    if (at < 0) return { label: `${n.file} §${name} [section marker not found]`, text: "", start: 1 };
    let end = L.findIndex((l, i) => i > at && /== §/.test(l)); if (end < 0 || end - at > maxLines) end = Math.min(L.length, at + maxLines);
    return { label: `${n.file} §${name}`, text: L.slice(at, end).join("\n"), start: at + 1 };
  }
  if (n.lines) {
    const a = Math.max(1, Math.min(...n.lines)), b = Math.min(L.length, Math.max(...n.lines), a + maxLines - 1);
    return { label: `${n.file}:${a}-${b}`, text: L.slice(a - 1, b).join("\n"), start: a };
  }
  return { label: `${n.file} (first 60 lines only: ask for a § section or a line range)`, text: L.slice(0, 60).join("\n"), start: 1 };
}

/* == §llm == prompt, API call, validation (the network is injected) == */

const SYSTEM = `You are the BLAST-SCOUR reviewer of a web app repo (plain JS/CSS client, Playwright + node smoke specs). You get a git diff chunk and the repo file list.
Find code OUTSIDE the diff that silently depends on what the diff changed and may now break or lie: JS that reads a changed CSS custom property or computed style, layout math that hardcodes the old size / radius / gap / offset, px or colour asserts in specs, selectors or class names that were renamed or removed, other CSS that repeats an old literal, text a spec asserts that the diff reworded. Only dependencies, never style nits, never the diff's own lines.
Reply with ONE JSON object and nothing else:
{"need_files": ["path", ...], "items": [{"file": "<existing repo path from the file list>", "anchor": "<function name, §section, selector or test title inside that file>", "kind": "token|literal|js-read|layout-math|assert", "cause": "<short: what changed, e.g. --r-surface 16->20>", "cause_file": "<the diff file that changed it>", "hits": [{"line": <int>, "snippet": "<the exact source line text>", "why": "<why it breaks>"}]}]}
The first message holds NO source code except the diff chunk: only CODEMAP.md, the codemap pages of the changed files and the file list. You cannot see file contents unless you ask: put up to 12 entries in need_files, each {"file": "<path>", "section": "§name"} (a section named in a file header, as in CODEMAP) or {"file": "<path>", "lines": [from, to]} (at most 400 lines); never a whole file. Items may then be empty. You get exactly those sections / ranges in the next message and must then answer with "need_files": [] and the final items. Every hit snippet must be an exact line of a file you were shown. If nothing depends on the change, answer {"need_files": [], "items": []}.`;

export function buildMessages({ chunk, fileList, known = [], files = null, codemap = "", users = [] }) {
  const knownTxt = known.length ? `\nAlready tracked, do NOT report again:\n${known.map(k => `- ${k.file} :: ${k.anchor} (${k.kind})`).join("\n")}\n` : "";
  // found by search, so a clash is seen also when its two halves came in different pushes, or one of them from main
  const usersTxt = users.length ? `\nLines elsewhere in the repo at this head that still name something this diff removed (check each one; they count as outside the diff even when this PR added them):\n${users.join("\n")}\n` : "";
  const cm = codemap ? `CODEMAP (the code map of this repo; no source code is attached):\n${codemap}\n\n` : "";
  // The file list goes first: it is the same for every chunk, so it stays in the provider's prefix cache (a hit costs 2% of a miss).
  const user = `Repo file list (${fileList.length} paths):\n${fileList.join("\n")}\n\n${cm}${knownTxt}\nDiff chunk:\n${chunk}${usersTxt}`;
  const msgs = [{ role: "system", content: SYSTEM }, { role: "user", content: user }];
  if (files) msgs.push({ role: "user", content: "Contents of the files you asked for (numbered with the real file line, `line| text`). Answer now with the final JSON, need_files = [].\n" + Object.entries(files).map(([p, t]) => `=== ${p}\n${t}`).join("\n") });
  return msgs;
}

export function numbered(text, cap = 60000, start = 1) {
  const s = text.split("\n").map((l, i) => `${i + start}| ${l}`).join("\n");
  return s.length > cap ? s.slice(0, cap) + "\n[... file cut ...]" : s;
}

const strip = (t) => t.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();

// Parse + validate the model's JSON text. Throws on a malformed shape (counts as an API failure: 1 retry). Returns { need, items }.
export function parseAnswer(content, { fileList, diffFiles }) {
  let o; try { o = JSON.parse(strip(String(content || ""))); } catch (e) { throw new Error("model reply is not JSON"); }
  if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("model reply is not a JSON object");
  const need = o.need_files === undefined ? [] : o.need_files;
  if (!Array.isArray(need)) throw new Error("need_files is not a list");
  let needs; try { needs = need.map(normNeed); } catch (e) { throw new Error(e.message); }
  // The model may ask for files without spelling out "items": [] on this first-round file request. Treat
  // a missing items only on a non-empty need_files turn as empty; every other bad shape still throws.
  const itemsIn = o.items === undefined && need.length > 0 ? [] : o.items;
  if (!Array.isArray(itemsIn)) throw new Error("items is not a list");
  const known = new Set(fileList), items = [], dropped = [];
  for (const x of itemsIn) {
    const bad = !x || typeof x.file !== "string" || typeof x.anchor !== "string" || !x.anchor.trim() || !KINDS.includes(x.kind) || typeof x.cause !== "string" || !Array.isArray(x.hits) || x.hits.some(h => !h || !Number.isInteger(h.line) || typeof h.snippet !== "string" || typeof h.why !== "string");
    if (bad) throw new Error("an item does not match the schema: " + JSON.stringify(x).slice(0, 160));
    if (!known.has(x.file)) { dropped.push(`${x.file}: not in the file list`); continue; }
    items.push({ file: x.file, anchor: x.anchor.trim(), kind: x.kind, cause: x.cause.trim().slice(0, 200), cause_file: typeof x.cause_file === "string" && diffFiles.includes(x.cause_file) ? x.cause_file : "", hits: x.hits });
  }
  return { need: needs.filter(n => known.has(n.file)).slice(0, 12), items, dropped };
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

// max_tokens a 4xx "too large" error allows: the largest number in the error body below the asked value (>= 1000), else 0 (no retry).
export function maxTokensCap(status, body, asked) {
  if (!(status >= 400 && status < 500) || !/max_(completion_)?tokens|output tokens|completion tokens/i.test(body)) return 0;
  const ns = (String(body).match(/\d+/g) || []).map(Number).filter(n => n >= 1000 && n < asked);
  return ns.length ? Math.max(...ns) : 0;
}

// One line about an empty reply (TQ-AFFBA9 / TQ-B207E5): finish_reason + token usage, never the key.
export function emptyReplyWhy(j) {
  const ch = j && j.choices && j.choices[0], u = (j && j.usage) || {};
  const reasoning = u.completion_tokens_details && u.completion_tokens_details.reasoning_tokens != null ? u.completion_tokens_details.reasoning_tokens : u.reasoning_tokens;
  const n = (v) => (v == null ? "?" : v);
  return `finish_reason=${n(ch && ch.finish_reason)} prompt_tokens=${n(u.prompt_tokens)} completion_tokens=${n(u.completion_tokens)} reasoning_tokens=${n(reasoning)}`;
}

// Default LLM transport. Node's global fetch (undici) has its own 300 s headers/body timeout that ignores
// the longer AbortSignal.timeout(SCOUR_RUNG_TIMEOUT_MS), so a slow reasoning call fails as "fetch failed"
// at ~300 s. Use node:http(s) directly so the caller's signal is the only deadline (currently 1800 s in CI).
// Returns the Response subset callOpenCode/callAnthropic use: { ok, status, statusText, text() }.
export function nodeFetch(url, { method = "GET", headers = {}, body = null, signal } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason || new Error("aborted")); return; }
    const target = new URL(url), hdrs = { ...headers };
    if (body != null && !Object.keys(hdrs).some(k => k.toLowerCase() === "content-length")) {
      hdrs["Content-Length"] = Buffer.byteLength(Buffer.isBuffer(body) ? body : String(body));
    }
    let response = null, settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(signal?.aborted && signal.reason ? signal.reason : err);
    };
    const req = (target.protocol === "http:" ? http : https).request(target, { method, headers: hdrs, signal }, (res) => {
      response = res;
      const chunks = [];
      res.on("data", (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
      res.on("error", fail);
      res.on("aborted", () => fail(new Error("response aborted")));
      res.on("end", () => {
        if (settled) return;
        settled = true;
        const status = res.statusCode || 0;
        const text = Buffer.concat(chunks).toString("utf8");
        resolve({ ok: status >= 200 && status < 300, status, statusText: res.statusMessage || "", text: async () => text });
      });
    });
    req.on("error", fail);
    if (signal) signal.addEventListener("abort", () => {
      const e = signal.reason || new Error("aborted");
      req.destroy(e); response?.destroy(e);
    }, { once: true });
    if (body != null) req.write(body);
    req.end();
  });
}

// Parse a chat-completions body: an SSE stream (stream:true) assembled from its deltas, or plain JSON when the server ignored
// stream. Returns { content, finish, usage, reasoning, sse }. Throws on a mid-stream error event or an SSE body cut before
// [DONE] / finish_reason. Reasoning keeps both wire names (reasoning_content, then reasoning) for the debug dump.
let reasoningSeq = 0;
export function parseChatStream(text) {
  const raw = String(text ?? ""), lines = raw.split(/\r\n|\r|\n/);
  const sse = lines.some(l => /^(?:data|event|id|retry):/.test(l) || l.startsWith(":"));
  if (!sse) {
    let j; try { j = JSON.parse(raw); } catch { throw new Error("API reply is not JSON"); }
    const ch = j && j.choices && j.choices[0], m = (ch && ch.message) || {};
    const rs = m.reasoning_content ?? m.reasoning ?? (ch && (ch.reasoning_content ?? ch.reasoning));
    return { content: typeof m.content === "string" ? m.content : "", finish: (ch && ch.finish_reason) ?? null, usage: j && j.usage, reasoning: typeof rs === "string" ? rs : "", sse: false };
  }
  let content = "", reasoning = "", finish = null, usage, done = false, ev = "", data = [];
  const fail = (m) => { throw new Error(`stream error: ${m}`); };
  const flush = () => {
    const name = ev, payload = data.join("\n").trim(); ev = ""; data = [];
    if (!payload) { if (name === "error") fail("server error event"); return; }
    if (payload === "[DONE]") { done = true; return; }
    let j; try { j = JSON.parse(payload); } catch { if (name === "error") fail(payload); throw new Error("API stream chunk is not JSON"); }
    if (j && j.error) fail(typeof j.error === "string" ? j.error : j.error.message || JSON.stringify(j.error));
    if (name === "error") fail(j && (j.message || j.error) || payload);
    if (j && j.usage) usage = j.usage;
    const ch = j && j.choices && j.choices[0]; if (!ch) return;
    if (ch.finish_reason != null) finish = ch.finish_reason;
    const d = ch.delta || {}, m = ch.message || {};
    const c = d.content !== undefined ? d.content : m.content, r = d.reasoning_content ?? d.reasoning ?? m.reasoning_content ?? m.reasoning;
    if (typeof c === "string") content += c;
    if (typeof r === "string") reasoning += r;
  };
  for (const l of lines) {
    if (!l.trim()) { flush(); continue; }
    if (l.startsWith(":")) continue;
    const m = /^([a-z]+):\s?(.*)$/i.exec(l);
    if (!m) continue;
    if (m[1].toLowerCase() === "data") {
      if (data.length) { const cur = data.join("\n").trim(); let ok = cur === "[DONE]"; if (!ok) { try { JSON.parse(cur); ok = true; } catch {} } if (ok) flush(); }
      data.push(m[2]);
    } else if (m[1].toLowerCase() === "event") ev = m[2].trim();
  }
  flush();
  if (!done && finish == null) throw new Error(`stream ended early: ${content.length} content chars`);
  return { content, finish, usage, reasoning, sse: true };
}

// Token usage of one call for the log: what was billed as fresh input, as a cache hit, and as output (the thinking is output).
export function usageLine(u) {
  if (!u) return "usage=none";
  const hit = u.prompt_cache_hit_tokens ?? u.prompt_tokens_details?.cached_tokens;
  return `tokens in=${u.prompt_tokens ?? "?"} cached=${hit ?? "?"} out=${u.completion_tokens ?? "?"}`;
}

// OpenAI-compatible chat completions. Never logs the key; error text is scrubbed.
// A 4xx that names a lower max_tokens cap is retried ONCE at that cap (logged); any other failure throws as before.
export async function callOpenCode(messages, { key, model, baseUrl, fetchFn = nodeFetch, opencode = true, timeoutMs = 240000, effort = process.env.SCOUR_EFFORT || EFFORT, maxTokens = Math.floor(+process.env.SCOUR_MAX_TOKENS) || MAX_TOKENS, log = () => {}, onUsage = () => {} }) {
  const post = (mt) => fetchFn(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, ...(opencode ? { "x-opencode-session": "blast-scour" } : {}) },
    body: JSON.stringify({ model, messages, temperature: 0, max_tokens: mt, ...(opencode ? { reasoning_effort: effort, stream: true, stream_options: { include_usage: true } } : {}), response_format: { type: "json_object" } }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const req = async (mt) => { try { const r = await post(mt); return { r, b: await r.text() }; } catch (e) { throw new Error(scrubError(e, "HTTP request failed", key)); } }; let { r: res, b: body } = await req(maxTokens);
  const cap = res.ok ? 0 : maxTokensCap(res.status, body, maxTokens);
  if (cap) {
    log(`scour: ${model} refused max_tokens=${maxTokens} (HTTP ${res.status}); retrying once with max_tokens=${cap} (the cap the error names)`);
    ({ r: res, b: body } = await req(cap));
  }
  if (!res.ok) throw new Error(scrubError(`HTTP ${res.status} ${body.slice(0, 200)}`, "HTTP error", key));
  let p; try { p = parseChatStream(body); } catch (e) { throw new Error(scrubError(e, "API reply is not JSON", key)); }
  const j = { choices: [{ message: { content: p.content }, finish_reason: p.finish }], usage: p.usage };
  let rf = "";
  try {
    rf = path.join(os.tmpdir(), `blast-scour-reasoning-${Date.now()}-${process.pid}-${++reasoningSeq}.txt`);
    fs.writeFileSync(rf, scrubError(p.reasoning, "", key), { mode: 0o600 });
  } catch (e) { rf = `(write failed: ${scrubError(e, "", key).slice(0, 80)})`; }
  log(`scour: ${model} stream${p.sse ? "" : " sse=false"} reasoning_chars=${p.reasoning.length} content_chars=${p.content.length} reasoning_file=${rf}`);
  log(`scour: ${usageLine(p.usage)}`); onUsage(p.usage);
  const c = j.choices[0].message.content;
  if (typeof c !== "string" || !c.trim()) throw new Error(scrubError(`API reply has no message content (${emptyReplyWhy(j)})`, "empty API reply", key));
  return c;
}

// Claude Messages API (raw node:https: this script has no dependencies). effort medium; no sampling params (400 on this model).
export async function callAnthropic(messages, { key, model = HEAVY_MODEL, fetchFn = nodeFetch, timeoutMs = 300000 }) {
  const res = await Promise.resolve().then(() => fetchFn(ANTHROPIC_URL, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model, max_tokens: 16000, system: messages.filter(m => m.role === "system").map(m => m.content).join("\n\n"), messages: messages.filter(m => m.role !== "system").map(m => ({ role: m.role, content: m.content })), output_config: { effort: "medium" } }),
    signal: AbortSignal.timeout(timeoutMs),
  })).catch((e) => { throw new Error(scrubError(e, "HTTP request failed", key)); });
  const body = await Promise.resolve().then(() => res.text()).catch((e) => { throw new Error(scrubError(e, "HTTP request failed", key)); });
  if (!res.ok) throw new Error(scrubError(`HTTP ${res.status} ${body.slice(0, 200)}`, "HTTP error", key));
  let j; try { j = JSON.parse(body); } catch { throw new Error("API reply is not JSON"); }
  if (j.stop_reason === "refusal") throw new Error("model refused");
  const t = (j.content || []).filter(b => b && b.type === "text").map(b => b.text).join("");
  if (!t.trim()) throw new Error("API reply has no text block");
  return t;
}

// Claude subscription pool: the CLI reads CLAUDE_CODE_OAUTH_TOKEN; the package is installed only in the CI scour job. Same model/effort.
export function callClaudeOauth(messages, { token, model = HEAVY_MODEL, spawnFn = spawnSync, timeoutMs = 300000 } = {}) {
  const system = messages.filter(m => m.role === "system").map(m => m.content).join("\n\n");
  const prompt = messages.filter(m => m.role !== "system").map(m => m.content).join("\n\n");
  const args = ["-p", "--model", model, "--effort", "medium", "--output-format", "text", "--tools", "", "--no-session-persistence"];
  if (system) args.push("--system-prompt", system);
  const cliEnv = { ...process.env, [OAUTH_ENV]: token };
  delete cliEnv.ANTHROPIC_API_KEY;   // the CI step has both secrets: force the subscription, not the API key
  const r = spawnFn("claude", args, { input: prompt, encoding: "utf8", timeout: timeoutMs, maxBuffer: 1 << 26, env: cliEnv });
  if (r.error) throw new Error(`claude -p failed: ${scrubError(r.error, "unknown error", token)}`);
  if (r.status !== 0) throw new Error(`claude -p exited ${r.status}: ${scrubError(String(r.stderr || "").trim(), "", token).slice(0, 200)}`);
  const text = String(r.stdout || "").trim();
  if (!text) throw new Error("claude -p reply has no text");
  return text;
}

// One deterministic 3/4 vs 1/4 roll from the seed (PR number + head SHA): sha1 -> a uniform 32-bit number. Pure.
export function pickPool(seed, weights = POOL_WEIGHTS) {
  const w = Array.isArray(weights) ? { oauth: weights[0], apikey: weights[1] } : weights || POOL_WEIGHTS;
  const a = Math.max(0, +w.oauth || 0), b = Math.max(0, +w.apikey || 0), total = a + b;
  if (!total) return "apikey";
  const n = parseInt(crypto.createHash("sha1").update(String(seed)).digest("hex").slice(0, 8), 16) / 0x100000000;
  return n < a / total ? "oauth" : "apikey";
}

// The model ladder. Light: OpenCode Go flash -> OpenCode Go GLM. Heavy: Sonnet via the oauth pool or the apikey pool (one roll per run).
export function makeRungs(env = process.env, { spawnFn = spawnSync, oauthRun = callClaudeOauth, pool = "apikey", log = () => {}, onUsage } = {}) {
  const lt = +env.SCOUR_RUNG_TIMEOUT_MS || 120000, go = env.SCOUR_BASE_URL || BASE_URL, mt = Math.floor(+env.SCOUR_MAX_TOKENS) || MAX_TOKENS;
  const light = [
    { name: "opencode-dsf", keyEnv: "OPENCODE_API_KEY", slowable: true, run: (m, o) => callOpenCode(m, { ...o, model: env.SCOUR_MODEL || MODEL, baseUrl: go, timeoutMs: lt, maxTokens: mt, log, onUsage }) },
    { name: "opencode-glm", keyEnv: "OPENCODE_API_KEY", slowable: false, run: (m, o) => callOpenCode(m, { ...o, model: GLM_MODEL, baseUrl: go, timeoutMs: lt, maxTokens: mt, log, onUsage }) },
  ];
  const heavy = { name: "sonnet", keyEnvs: [OAUTH_ENV, "ANTHROPIC_API_KEY"], pools: {
    oauth: { keyEnv: OAUTH_ENV, run: (m, o) => oauthRun(m, { token: o.key, spawnFn, timeoutMs: 300000 }) },
    apikey: { keyEnv: "ANTHROPIC_API_KEY", run: (m, o) => callAnthropic(m, { key: o.key, fetchFn: o.fetchFn }) },
  } };
  heavy.run = async (messages, o) => {
    const order = pool === "oauth" ? ["oauth", "apikey"] : ["apikey", "oauth"], errs = [];
    for (let i = 0; i < 2; i++) {
      const name = order[i], p = heavy.pools[name], key = env[p.keyEnv], other = order[1 - i];
      if (!key) {
        errs.push(`${name}: ${p.keyEnv} is not set`);
        if (i === 0) { log(`scour: sonnet ${name} failed (${p.keyEnv} is not set), trying ${other}`); continue; }
        throw new Error(`both sonnet pools failed: ${errs.join("; ")}`);
      }
      try {
        const text = await p.run(messages, { key, fetchFn: o.fetchFn });
        log(`scour: rung sonnet via ${name}`);
        return text;
      } catch (e) {
        const reason = scrubError(e, "unknown error", key).slice(0, 200);
        errs.push(`${name}: ${reason}`);
        if (i === 0 && !/(^|\D)(401|403|429)(\D|$)/.test(reason)) throw new Error(`${name}: ${reason}`);
        if (i === 0) { log(`scour: sonnet ${name} failed (${reason}), trying ${other}`); continue; }
        throw new Error(`both sonnet pools failed: ${errs.join("; ")}`);
      }
    }
  };
  return { light, heavy };
}

// ladder(messages) -> { text, rung, secs }. State (heavy) and the pool roll live across chunks. A rung whose key env is missing is skipped with a log line.
// A DeepSeek call slower than slowMs (even one that then failed) flips the run to heavy: the rest of that chunk and every later chunk try Sonnet first.
// fetchFn defaults to nodeFetch, not the global fetch: rungs spread {key, fetchFn} into callOpenCode/callAnthropic,
// so a global-fetch default here overrode their nodeFetch default and brought back undici's 300 s cut (TQ-97B77D).
export function makeLadder({ env = process.env, fetchFn = nodeFetch, log = () => {}, onUsage, clock = Date.now, slowMs = SLOW_MS, seed = `${env.PR_NUMBER || ""}:${env.HEAD_SHA || ""}`, weights = POOL_WEIGHTS, pick = pickPool, spawnFn = spawnSync, oauthRun = callClaudeOauth } = {}) {
  const pool = pick(seed, weights) === "oauth" ? "oauth" : "apikey";
  const { light, heavy } = makeRungs(env, { spawnFn, oauthRun, pool, log, onUsage }), state = { heavy: false }, skipped = new Set();
  const heavyOff = env.SCOUR_HEAVY === "off", lightRungs = heavyOff ? light.slice(0, 1) : light;   // SCOUR_HEAVY=off: primary rung only (a failed chunk goes red, never GLM/Sonnet)
  return async function ladder(messages) {
    const queue = state.heavy && !heavyOff ? [heavy, ...lightRungs] : [...lightRungs], errs = []; let triedHeavy = false;
    while (queue.length) {
      const r = queue.shift(), key = env[r.keyEnv];
      if (r === heavy) triedHeavy = true;
      if (r.keyEnvs ? !r.keyEnvs.some(k => env[k]) : !key) {
        if (!skipped.has(r.name)) {
          skipped.add(r.name);
          log(`scour: rung ${r.name} skipped: ${r.keyEnvs ? r.keyEnvs.join(" and ") : r.keyEnv} is not set`);
        }
        errs.push(`${r.name}: no key`); continue;
      }
      const t0 = clock(), slowNow = () => { if (!heavyOff && r.slowable && clock() - t0 > slowMs && !state.heavy) { state.heavy = true; log(`scour: ${r.name} took more than ${slowMs / 1000}s: heavy rung (${HEAVY_MODEL}) from now on`); if (!triedHeavy) queue.unshift(heavy); } };
      try {
        const text = await r.run(messages, { key, fetchFn });
        slowNow();
        return { text, rung: r.name, secs: (clock() - t0) / 1000 };
      } catch (e) {
        slowNow();
        const msg = scrubError(e, "unknown error", key).slice(0, 200);
        log(`scour: rung ${r.name} failed after ${((clock() - t0) / 1000).toFixed(1)}s: ${msg}`); errs.push(`${r.name}: ${msg}`);
      }
    }
    const err = new Error(scrubError("every rung failed: " + errs.join("; "), "every rung failed")); err.allFailed = true; throw err;
  };
}

// One diff chunk -> verified items. api(messages) -> text | { text, rung, secs }. Up to 2 rounds (round 1 may ask for files). Each api call retries once.
// A reply that is not JSON or has the wrong shape is logged (first 300 chars, TQ-CDF662) and takes that same one retry; no extra loop.
// Unit store (TQ-7A760C): one file per unit, named by its CONTENT key = the diff text without line numbers + the repo lines that still name what it
// removed + model, effort and prompt. Not in the key: head sha, file list, codemap, known items. So a rebase, a marks commit, a docs commit or
// another unit's timeout never pays for it again. { items } = read; { fails: n } = n calls with it were paid for and gave nothing.
const MAX_FAILS = 2;
export const unitKey = ({ unit, users = [], model = "", effort = "" }) => { const h = unit.head || "", rf = /^rename from (.*)$/m.exec(h), rt = /^rename to (.*)$/m.exec(h), mem = /^(deleted file|new file) .*$/m.exec(h)?.[0] || (rf ? `rename ${unit.oldFile || rf[1]} -> ${unit.newFile || (rt ? rt[1] : unit.file || "")}` : ""), om = /^old mode .*$/m.exec(h)?.[0], nm = /^new mode .*$/m.exec(h)?.[0], key = [2, sha1(SYSTEM), model, effort, unit.file, mem, unit.body, users]; if (!unit.body && unit.rawHash && (BANK_FILE.test(h) || /^(?:Binary files .* differ|GIT binary patch)$/m.test(h) || /^(?:old|new) mode /m.test(h))) key.push(unit.rawHash); if (unit.body && om && nm) key.push(om, nm); return sha1(JSON.stringify(key)); };
const validStoreItems = (items) => Array.isArray(items) && items.every(x => x && typeof x === "object" && !Array.isArray(x) && typeof x.file === "string" && typeof x.anchor === "string" && !!x.anchor.trim() && KINDS.includes(x.kind) && typeof x.cause === "string" && Array.isArray(x.hits) && x.hits.length > 0 && x.hits.every(h => h && typeof h === "object" && Number.isInteger(h.line) && typeof h.snippet === "string" && typeof h.why === "string"));

function unitStore(dir, log) {
  const f = (key) => path.join(dir, `${key}.json`);
  return {
    read(key) {
      if (!dir) return {};
      let raw; try { raw = fs.readFileSync(f(key), "utf8"); } catch (e) { if (e.code !== "ENOENT") log(`scour: unit store read failed (${scrubError(e).slice(0, 120)}), calling the model`); return {}; }
      try { const o = JSON.parse(raw); if (!o || typeof o !== "object" || Array.isArray(o) || o.key !== key || !(validStoreItems(o.items) || (o.items === undefined && o.fails > 0))) throw new Error("bad entry shape"); return o; }
      catch (e) { log(`scour: unit store entry unreadable (${scrubError(e).slice(0, 120)}), calling the model`); return {}; }
    },
    write(key, o) {
      if (!dir) return;
      const tmp = `${f(key)}.tmp-${process.pid}`;
      try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(tmp, JSON.stringify({ key, ...o })); fs.renameSync(tmp, f(key)); }
      catch (e) { log(`scour: unit store write failed (${scrubError(e).slice(0, 120)}); continuing without it`); }
    },
  };
}

export async function scourChunk({ chunk, fileList, known, diffFiles, readFile, api, codemap = "", users = [], log = () => {}, sleep = (ms) => new Promise(r => setTimeout(r, ms)) }) {
  const first = buildMessages({ chunk, fileList, known, codemap, users });
  const used = []; let secs = 0;
  const ask = async (messages) => {
    let last;
    for (let a = 0; a < 2; a++) {
      try {
        const x = await api(messages); if (x && x.rung) { used.push(x.rung); secs += x.secs || 0; }
        const text = typeof x === "string" ? x : x.text;
        try { return parseAnswer(text, { fileList, diffFiles }); }
        catch (e) { log(`scour: bad reply shape (${scrubError(e)})${a === 0 ? ", retrying once" : ""}; first 300 chars: ${JSON.stringify(scrubError(String(text || "").slice(0, 300), ""))}`); throw e; }
      }
      catch (e) { last = e; if (e.allFailed) break; if (a === 0) await sleep(2000); }   // a ladder with every rung down is not retried again
    }
    throw Object.assign(last, { replied: used.length > 0 });   // replied: a bad answer was paid for
  };
  let r = await ask(first);
  const items = [...r.items], dropped = [...r.dropped];
  if (r.need.length) {
    const files = {}; for (const n of r.need) { try { const x = extractNeed(readFile(n.file) || "", n); files[x.label] = numbered(x.text, 60000, x.start); } catch { /* unreadable: skip */ } }
    r = await ask(buildMessages({ chunk, fileList, known, files, codemap, users }));
    items.push(...r.items); dropped.push(...r.dropped);
  }
  const v = verifyItems(items, readFile);
  return { items: v.kept, dropped: [...dropped, ...v.dropped], rung: [...new Set(used)].join("+") || "api", secs };
}

export function llmItems(raw, sha) {
  return raw.map(r => ({ id: itemId(r.file, r.anchor, r.kind), file: r.file, anchor: r.anchor, kind: r.kind, cause: r.cause, source: "llm", cause_files: r.cause_file ? [r.cause_file] : [], cause_hash: "", scoured_sha: sha, status: "open", reason: "", by: "", ts: "", hits: r.hits }));
}

/* == §scour == the whole run, all IO injected (so --self-test needs no git or network) == */

// ctx: { pr, headSha, baseSha, now, model, existingText, openText (the JSONL of the last run on this PR, maybe never committed), blastJson,
//        diff (the PR's whole diff), fileList, readFile, grep(words) -> [{ file, text }] lines at head, api (null = no key; an error with .stop = the
//        budget says stop), labels, sameCode, chunkChars, maxChunks, cacheDir, clock, log }
// Every unit of the diff must be read before the run is ok; the unit store says which ones are. Returns { ok, text (new JSONL), items, notes, unavailable, itemsChanged }.
export async function scour(ctx) {
  const log = ctx.log || (() => {}), clock = ctx.clock || Date.now, max = ctx.chunkChars || 30000;
  const ex = parseJsonl(ctx.existingText), store = unitStore(ctx.cacheDir || "", log), causeHash = causeHashes(ctx.diff);
  const onFile = new Set(ex.items.map(i => i.id));   // an open finding of an earlier run stays until it is marked in the branch or its line is gone
  const existing = [...ex.items, ...verifyItems(parseJsonl(ctx.openText).items.filter(i => i.source === "llm" && i.status === "open" && !onFile.has(i.id)), ctx.readFile).kept];
  // Script seeds come first and are merged and written also when the model part stops (size, budget) or is down.
  const seeds = [...seedItems(ctx.blastJson || { tokens: [], specs: [] }, ctx.headSha), ...moverSeeds({ diff: ctx.diff, readFile: ctx.readFile, fileList: ctx.fileList, sha: ctx.headSha })];
  let raw = [], unavailable = "", stopped = false, failedChunk = 0, finishedChunks = 0, packs = [];
  const prompted = [];   // the diff text of each piece, taken from the message the model gets
  const units = unitsOf(ctx.diff, max, shownBlock), effort = ctx.effort || process.env.SCOUR_EFFORT || EFFORT;
  for (const u of units) u.gone = goneWords(u, ctx.readFile(u.newFile || u.file));
  const lines = ctx.grep ? ctx.grep([...new Set(units.flatMap(u => u.gone))]) : [], byWord = new Map();
  for (const l of lines) for (const w of new Set([...(l.text.match(WORD) || []), ...(l.text.match(/[\w.-]+/g) || [])])) { if (!byWord.has(w)) byWord.set(w, []); byWord.get(w).push(l); }
  for (const u of units) {   // a word with more than 20 users says nothing about this diff
    u.users = [...new Set(u.gone.flatMap(w => { const x = (byWord.get(w) || []).filter(l => l.file !== (u.newFile || u.file)); return x.length > 20 ? [] : x.map(l => `${l.file}: ${l.text.trim().slice(0, 200)}`); }))].sort().slice(0, 40);
    u.key = unitKey({ unit: u, users: u.users, model: ctx.model, effort });
    const e = store.read(u.key); u.read = !!e.items; u.fails = e.fails || 0;
    if (e.items) raw.push(...verifyItems(e.items, ctx.readFile).kept);
  }
  const todo = units.filter(u => !u.read), dead = todo.filter(u => u.fails >= MAX_FAILS && isCodeFile(u.file));
  if (units.length) log(`scour: ${units.length} unit(s), ${units.length - todo.length} already read`);
  if (todo.some(u => isCodeFile(u.file))) {   // docs and workflow units alone never start a review
    const md = (u) => /\.md$/i.test(u.file), live = todo.filter(u => u.fails < MAX_FAILS);
    packs = addFillers(packUnits(live.filter(u => !md(u)), max), live.filter(md), max);
    if (!packs.some(p => p.some(u => isCodeFile(u.file)))) packs = [];
    try {
      if (!ctx.api) throw new Error("no scour key is set (OPENCODE_API_KEY / CLAUDE_CODE_OAUTH_TOKEN / ANTHROPIC_API_KEY)");
      const chunkCap = ctx.maxChunks || 30;
      if (packs.length > chunkCap) { stopped = true; throw new Error(`diff needs ${packs.length} pieces, over the ${chunkCap}-piece limit (SCOUR_MAX_CHUNKS)`); }
      // mover is a script-only kind (not in KINDS): showing it to the model invites a copied kind that parseAnswer rejects.
      const known = existing.filter(i => i.kind !== "mover").map(i => ({ file: i.file, anchor: i.anchor, kind: i.kind }));
      for (const [n, pack] of packs.entries()) {
        const files = [...new Set(pack.flatMap(unitPaths))], t0 = clock();
        try {
          const api = (m) => { prompted[n] ??= m[1].content.split("\nDiff chunk:\n").slice(1).join("\nDiff chunk:\n"); return ctx.api(m); };
          const r = await scourChunk({ chunk: packText(pack), users: [...new Set(pack.flatMap(u => u.users))], fileList: ctx.fileList, known, diffFiles: files, readFile: ctx.readFile, api, sleep: ctx.sleep, log,
            codemap: codemapPages({ files, fileList: ctx.fileList, readFile: ctx.readFile }) });
          log(`scour: chunk ${n + 1}/${packs.length}: rung=${r.rung} model=${ctx.model} s=${r.secs.toFixed(1)} items=${r.items.length}${r.dropped.length ? ` (${r.dropped.length} dropped: ${r.dropped.slice(0, 3).join("; ")})` : ""}`);
          raw.push(...r.items); finishedChunks++;
          for (const u of pack) store.write(u.key, { items: storeItemsForUnit(u, pack, r.items) });
        } catch (e) {
          const msg = scrubError(e); failedChunk ||= n + 1; unavailable ||= `piece ${n + 1}/${packs.length} failed: ${msg}`;
          if (e && e.stop) { unavailable = msg; stopped = true; break; } log(`scour: chunk ${n + 1}/${packs.length} FAILED: ${msg}`);
          // paid = it answered badly or ran long. A refused call (429, 503) costs nothing and says nothing about the content.
          if ((e && e.replied) || clock() - t0 > 30000) for (const u of pack) store.write(u.key, { fails: u.fails + 1 });
        }
      }
    } catch (e) { unavailable = scrubError(e); }
    if (stopped || prompted.length < packs.length) log("scour: cut pieces: not counted, the run stopped before every piece was sent");
    else {
      const cut = cutPieces(ctx.diff, [...prompted, ...units.filter(u => u.read).map(u => u.body)], shownBlock);
      log(`scour: cut pieces: ${cut.code.length}${cut.code.length ? ` (${[...new Set(cut.code)].join(", ")})` : ""}${cut.docs.length ? `; docs not sent whole: ${cut.docs.length}` : ""}`);
    }
    if (dead.length && !unavailable) { stopped = true; unavailable = `${dead.length} piece(s) failed ${MAX_FAILS} paid calls and are not sent again until they change, split the change in ${[...new Set(dead.map(u => u.file))].join(", ")}`; }
  } else log("scour: no unread code: LLM pass skipped");
  let override = null;
  if (unavailable) {
    override = overrideOk({ overrides: ex.overrides, labels: ctx.labels || [], headSha: ctx.headSha, now: ctx.now, sameCode: ctx.sameCode });
    log(`scour: API failed (${unavailable})`);
    if (override.ok) log(`scour: override accepted: ${override.why}. The LLM pass is SKIPPED for this head.`);
  }
  // Always merge seeds + existing JSONL + the raw items of finished chunks: a later chunk failure keeps what already passed verification.
  const m = mergeItems({ existing, seeds, llm: llmItems(raw, ctx.headSha), causeHash, sha: ctx.headSha });
  // scoured_sha = the last head whose every unit was read (information only: the unit store decides what is sent)
  const meta = { meta: "blast-scour", scoured_sha: unavailable ? (ex.meta?.scoured_sha || "") : ctx.headSha, base_sha: ctx.baseSha, ts: new Date(ctx.now).toISOString(), model: ctx.model, pr: ctx.pr };
  const text = toJsonl({ meta, items: m.items, overrides: ex.overrides });
  const strip = (t) => parseJsonl(t).items.map(i => JSON.stringify(i)).sort().join("\n");
  const itemsChanged = strip(text) !== strip(ctx.existingText || "");
  if (unavailable && !override.ok) {
    const chunkFail = { failed: failedChunk, total: packs.length, finished: finishedChunks, items: raw.length };
    // a stop is no outage: it must not send the same diff to a box seat, which spends the same plan
    return { ok: false, stopped, unavailable: stopped ? `STOPPED, ${unavailable}. Do not review it elsewhere: the box seats spend the same plan` : `${UNAVAILABLE} (${override.why}): ${unavailable}`, items: m.items, text, notes: m.notes, itemsChanged, chunkFail };
  }
  return { ok: true, unavailable: "", items: m.items, text, notes: m.notes, itemsChanged };
}

/* == §git == the real IO == */

function git(repo, args, opt = {}) {
  const r = spawnSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 1 << 29, ...opt });
  return { ok: r.status === 0, out: r.stdout || "", err: r.stderr || "" };
}
const EXCL = [":(exclude).blast", ":(exclude)*.lock", ":(exclude)package-lock.json", ":(exclude)client/vendor", ":(exclude)*.min.js",
  // TQ-B3CB8D (Tony Dec 26): two files no reader can learn from. The Mermaid copy is compared byte for byte with a fresh build (tests/mermaid-api.test.mjs AC1); the other is base64 fonts of a test page. Whole paths, never a pattern.
  ":(exclude)api/_mermaid/vendor.mjs", ":(exclude)tests/fixtures/kind-mock/fonts.css"];
const SKIP_LIST = /(^|\/)(node_modules|vendor|\.blast)\/|\.(png|jpe?g|gif|webp|ico|svg|woff2?|ttf|otf|mp4|pdf|lock)$/i;

function gather({ repo, base, head, pr }) {
  const cands = base ? [base] : ["origin/main", "main"];
  let mb = null;
  for (const c of cands) { const r = git(repo, ["merge-base", c, head]); if (r.ok) { mb = r.out.trim(); break; } }
  if (!mb) throw new Error(`no base ref (${base || "origin/main or main"}); fetch it or pass --base`);
  const jf = path.join(repo, ".blast", `pr-${pr}.jsonl`);
  const existingText = fs.existsSync(jf) ? fs.readFileSync(jf, "utf8") : "";
  const diff = git(repo, ["diff", "--no-color", "-U3", mb, head, "--", ".", ...EXCL]).out;
  const fileList = git(repo, ["ls-tree", "-r", "--name-only", head]).out.split("\n").filter(f => f && !SKIP_LIST.test(f)).slice(0, 8000);
  const bj = spawnSync(process.execPath, [path.join(HERE, "blast-radius.mjs"), "--list", "--json", "--repo", repo, "--base", mb, "--head", head], { encoding: "utf8", maxBuffer: 1 << 28 });
  if (bj.status !== 0) throw new Error("blast-radius --list --json failed: " + (bj.stderr || "").trim().split("\n").pop());
  const blastJson = JSON.parse(bj.stdout);
  const readFile = (p) => git(repo, ["show", `${head}:${p}`]).out;
  const sameCode = (sha) => { const r = git(repo, ["diff", "--name-only", sha, head]); return r.ok && r.out.split("\n").filter(Boolean).every(f => f.startsWith(".blast/")); };
  const grep = (words) => {   // every line at head that names one of the words, outside the docs and the data
    if (!words.length) return [];
    const r = spawnSync("git", ["-C", repo, "grep", "-FIw", "--full-name", "-f", "-", head, "--", ".", ...EXCL, ":(exclude)*.md", ":(exclude)server/data", ":(exclude)archive", ":(exclude)*.svg"], { input: words.join("\n") + "\n", encoding: "utf8", maxBuffer: 1 << 29 });
    return (r.stdout || "").split("\n").filter(Boolean).map(l => { const x = l.slice(head.length + 1), i = x.indexOf(":"); return { file: x.slice(0, i), text: x.slice(i + 1) }; });
  };
  return { baseSha: mb, existingText, grep, diff, fileList, blastJson, readFile, sameCode, jsonlPath: jf };
}

/* == §main == */

// % of the OpenCode Go week already used, null when the page cannot be read.
async function weekUsed() {
  try {
    const r = await nodeFetch(`${process.env.SCOUR_BASE_URL || BASE_URL}/usage`, { method: "GET", headers: { Authorization: `Bearer ${process.env.OPENCODE_API_KEY}` }, signal: AbortSignal.timeout(10000) });
    return r.ok ? weekPctOf(JSON.parse(await r.text())) : null;
  } catch { return null; }
}

const labelsOf = () => (process.env.LABELS || "").split("\n").map(s => s.trim()).filter(Boolean);

function printTable(items) {
  if (!items.length) { console.log("blast-scour: no items."); return; }
  console.log(table(items));
  console.log(findingsBlock(items));
}

function printCheck(items) {
  printTable(items);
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
  if (has("--codemap-gate")) {
    const r = codemapGate({ files: (process.env.FILES || "").split("\n").filter(Boolean), createdAt: process.env.PR_CREATED_AT || "", author: process.env.AUTHOR || "", headRef: process.env.HEAD_REF || "" });
    console.log(`codemap_gate=${r.state}\nreason=${r.reason}`);
    if (r.state === "fail") console.error(`codemap-gate: RED: ${r.reason}`);
    return r.state === "fail" ? 1 : 0;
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
  const cacheDir = has("--dry") ? "" : process.env.SCOUR_CACHE_DIR || path.join(os.tmpdir(), "blast-scour-cache"), openFile = path.join(cacheDir, `items-pr-${pr}.jsonl`);
  const openText = cacheDir && fs.existsSync(openFile) ? fs.readFileSync(openFile, "utf8") : "";   // there = this PR was reviewed before
  // The meter: $ of this run, in <cache dir>/spent (cents) before and after every call, so a cancelled call is counted too.
  const inCi = process.env.SCOUR_CACHES_JSON !== undefined, spent = inCi ? spentToday({ json: process.env.SCOUR_CACHES_JSON, pr, now: Date.now() }) : { pr: 0, repo: 0 };
  let run = 0, last = null;
  const cost = () => {   // the last line of every run: log + CI step summary. Outside CI no counter is read.
    const line = costLine({ spent: inCi ? spent : null, run });
    console.error(line);
    if (process.env.GITHUB_STEP_SUMMARY) try { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + "\n"); } catch (e) { console.error(`scour: step summary not written (${scrubError(e).slice(0, 120)})`); }
  };
  let g;
  try { g = gather({ repo, base: arg("--base"), head, pr }); } catch (e) { console.error("blast-scour: " + scrubError(e)); cost(); return 1; }
  const model = process.env.SCOUR_MODEL || MODEL, log = (s) => console.error(s);
  const meter = (usd) => { run += usd; if (cacheDir) try { fs.mkdirSync(cacheDir, { recursive: true }); fs.writeFileSync(path.join(cacheDir, "spent"), String(Math.ceil(run * 100))); } catch { /* the save step then keeps the old number */ } };
  meter(0);
  const ladder = makeLadder({ log, seed: `${pr}:${headSha}`, onUsage: (u) => { last = u; } });
  let quiet = null;   // one wait, before the first paid call of a PR that was reviewed before (the first review starts at once, Tony Dec 22)
  const settle = () => (quiet ??= (async () => {
    const ms = openText ? quietMs({ pushedAt: process.env.SCOUR_PUSHED_AT, quietMin: process.env.SCOUR_QUIET_MIN, now: Date.now() }) : 0;
    if (ms > 0) { log(`scour: waiting ${Math.ceil(ms / 1000)} s for the branch to stay quiet (a new push cancels this run)`); await new Promise(ok => setTimeout(ok, ms)); }
  })());
  const paid = async (m) => {
    await settle();
    const why = fuse({ spent, run, weekPct: inCi ? await weekUsed() : null });
    if (why) throw Object.assign(new Error(`usage limit: ${why}`), { stop: true, allFailed: true });
    const t0 = Date.now(), hold = callCost({ secs: 160, at: t0 }); last = null; meter(hold);
    let ok = false;
    try { const x = await ladder(m); ok = true; return x; }
    finally { const secs = (Date.now() - t0) / 1000; meter((last || ok || secs > 30 ? callCost({ usage: last, secs, at: t0 }) : 0) - hold); }
  };
  const r = await scour({
    pr, headSha: git(repo, ["rev-parse", head]).out.trim() || headSha, baseSha: g.baseSha, now: Date.now(), model, existingText: g.existingText, openText, blastJson: g.blastJson,
    diff: g.diff, grep: g.grep, fileList: g.fileList, readFile: g.readFile, sameCode: g.sameCode, labels: labelsOf(),
    chunkChars: +process.env.SCOUR_CHUNK_CHARS || 30000, maxChunks: +process.env.SCOUR_MAX_CHUNKS || 30,
    cacheDir,
    api: paid, log,
  });
  if (cacheDir) try { fs.mkdirSync(cacheDir, { recursive: true }); fs.writeFileSync(openFile, r.text); } catch (e) { log(`scour: findings not kept for the next run (${scrubError(e).slice(0, 120)})`); }
  if (!r.ok) {
    const cf = r.chunkFail;
    if (cf) console.error(`scour: chunk ${cf.failed}/${cf.total} FAILED (${r.unavailable}); keeping ${cf.items} item(s) from ${cf.finished} finished chunk(s)`);
    console.error(`blast-scour: ${r.unavailable}`);
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `stopped=${!!r.stopped}\n`);
    for (const n of r.notes) console.error(`blast-scour: ${n}`);
    if (!has("--dry") && (r.items.length || g.existingText)) { fs.mkdirSync(path.dirname(jf), { recursive: true }); fs.writeFileSync(jf, r.text); }
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `items_changed=${r.itemsChanged}\n`);
    printTable(r.items);
    cost();
    return 1;
  }
  for (const n of r.notes) console.error(`blast-scour: ${n}`);
  if (!has("--dry") && (r.items.length || g.existingText)) { fs.mkdirSync(path.dirname(jf), { recursive: true }); fs.writeFileSync(jf, r.text); }
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `items_changed=${r.itemsChanged}\n`);
  console.error(r.itemsChanged ? `blast-scour: ${path.relative(repo, jf)} CHANGED: commit it to the PR branch (the CI artifact has it), then mark each open item.` : "blast-scour: the committed JSONL is up to date.");
  printTable(r.items);
  cost();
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
  const base = { pr: "9", headSha: HEAD, baseSha: "c".repeat(40), now: NOW, model: "m", blastJson, diff, fileList, readFile: (p) => files[p] || "", labels: [], sameCode: () => false, sleep: async () => {} };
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
  const r2 = await scour({ ...base, headSha: HEAD2, existingText: committed, diff: "diff --git a/tests/a.pw.mjs b/tests/a.pw.mjs\n@@ -1 +1 @@\n-a\n+b\n", api: async () => reply({ need_files: [], items: [] }) });
  eq(r2.items.every(i => i.status === "remedied"), true, "statuses carry when the delta does not touch the cause");
  eq(r2.itemsChanged, false, "a carry with nothing new does not ask for a commit (scoured_sha stays the sha that found the item)");
  // 5. reopen: (a) the token value changed again, (b) the delta touches an LLM item's cause file
  const bj2 = { ...blastJson, tokens: [{ ...blastJson.tokens[0], now: ["24px"] }] };
  const r3 = await scour({ ...base, headSha: HEAD2, existingText: committed, blastJson: bj2, diff: diff.replace("20px", "24px"), api: async () => reply({ need_files: [], items: [] }) });
  const byKind = Object.fromEntries(r3.items.map(i => [i.source + ":" + i.kind, i.status]));
  eq(byKind["script:token"], "open", "script item reopens when old -> new changed");
  eq(byKind["llm:js-read"], "open", "LLM item reopens when the diff of its cause file changed");
  eq(r3.items.find(i => i.source === "llm").prev_status, "remedied", "reopened item remembers its old status");
  eq(r3.notes.length >= 2, true, "reopen is reported");
  // 6. a script item the token scan no longer finds is dropped; an LLM item carries
  const r4 = await scour({ ...base, headSha: HEAD2, existingText: committed, blastJson: { tokens: [], specs: [] }, diff: "", api: null });
  eq(r4.items.map(i => i.source), ["llm"], "obsolete script items dropped, LLM item carried (no LLM call for a non-code delta)");
  // 7. API down: 1 retry then unavailable; override rules
  let tries = 0;
  const down = async () => { tries++; throw new Error("HTTP 503"); };
  const r5 = await scour({ ...base, existingText: "", api: down });
  eq([r5.ok, tries], [false, 2], "1 retry, then unavailable");
  eq(r5.unavailable.startsWith(UNAVAILABLE), true, "message names the box-seat DeepSeek fallback and scour-ok-tony");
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
  eq(packUnits(unitsOf(big), 130).length, 3, "packs respect the cap"); eq(packUnits(unitsOf(big), 1e6).length, 1, "one pack when it fits");
  eq(scope({ files: ["README.md", "brain/x.txt", ".github/a.yml", ".blast/pr-1.jsonl"] }).run, false, "docs-only diff is skipped");
  eq(scope({ files: ["README.md", "client/a.css"] }).run, true, "a code file runs");
  eq(scope({ files: ["client/a.css"], author: "dependabot[bot]" }).run, false, "dependabot skipped");
  eq(scope({ files: ["client/a.css"], headRef: "dependabot/npm/x" }).run, false, "dependabot branch skipped");
  const rt = parseJsonl(toJsonl({ meta: { meta: "blast-scour", scoured_sha: "s" }, items: done, overrides: [{ override: "scour-unavailable", head_sha: "h", ts: "t" }] }));
  eq([rt.items.length, rt.overrides.length, rt.meta.scoured_sha, rt.bad.length], [done.length, 1, "s", 0], "JSONL round trip");
  eq(table(done).split("\n").length, done.length + 2, "table = header + rule + rows");
  // 9. heavy pool: deterministic ~3/4 oauth roll; missing or auth-failed oauth falls back to the API key once; both missing = skip
  const picks = Array.from({ length: 1000 }, (_, i) => pickPool(`pr-${i}:${HEAD}`));
  const share = picks.filter(p => p === "oauth").length / picks.length;
  eq([share >= 0.70 && share <= 0.80, new Set(picks).size], [true, 2], `pickPool: oauth share ${share.toFixed(3)} in [0.70,0.80], both pools used`);
  eq(pickPool("9:" + HEAD), pickPool("9:" + HEAD), "same seed -> same pool");
  eq(makeRungs({ OPENCODE_API_KEY: "k1", OPENROUTER_API_KEY: "k2" }).light.map(r => r.name), ["opencode-dsf", "opencode-glm"], "the OpenRouter rung is gone");
  let spawned;
  const oauthText = callClaudeOauth([{ role: "system", content: "S" }, { role: "user", content: "U" }], { token: "oauth-token-xyz", spawnFn: (bin, args, opt) => { spawned = { bin, args, opt }; return { status: 0, stdout: "{}", stderr: "" }; } });
  eq([oauthText, spawned.bin, spawned.args.includes("claude-sonnet-5-5"), spawned.args.includes("medium"), spawned.opt.input, spawned.opt.env.CLAUDE_CODE_OAUTH_TOKEN, spawned.opt.env.ANTHROPIC_API_KEY], ["{}", "claude", true, true, "U", "oauth-token-xyz", undefined], "oauth calls claude -p with the heavy model/effort and no API key");
  const chat = { ok: true, status: 200, text: async () => reply({ choices: [{ message: { content: "{}" } }] }) };
  const claude = { ok: true, status: 200, text: async () => reply({ stop_reason: "end_turn", content: [{ type: "text", text: "{}" }] }) };
  const poolFetch = (urls) => async (u) => { urls.push(u); if (u.includes("opencode.ai")) return chat; if (u === ANTHROPIC_URL) return claude; throw new Error("unexpected " + u); };
  const heavy = async (env, urls, logs, opts = {}) => { const l = makeLadder({ env, fetchFn: poolFetch(urls), log: (s) => logs.push(s), slowMs: -1, clock: () => 0, ...opts }); await l([]); return l([]); };
  let urls = [], logs = [];
  let h = await heavy({ OPENCODE_API_KEY: "k1", ANTHROPIC_API_KEY: "k3" }, urls, logs, { pick: () => "oauth" });
  eq([h.rung, logs.includes("scour: sonnet oauth failed (CLAUDE_CODE_OAUTH_TOKEN is not set), trying apikey"), logs.includes("scour: rung sonnet via apikey")], ["sonnet", true, true], "missing oauth token -> apikey, fallback logged");
  urls = []; logs = [];
  h = await heavy({ OPENCODE_API_KEY: "k1", CLAUDE_CODE_OAUTH_TOKEN: "oauth-token-xyz", ANTHROPIC_API_KEY: "k3" }, urls, logs, { pick: () => "oauth", oauthRun: async () => { throw new Error("HTTP 401 bad token"); } });
  eq([h.rung, logs.includes("scour: sonnet oauth failed (HTTP 401 bad token), trying apikey")], ["sonnet", true], "oauth 401 -> apikey once");
  urls = []; logs = [];
  await heavy({ OPENCODE_API_KEY: "k1", CLAUDE_CODE_OAUTH_TOKEN: "oauth-token-xyz" }, urls, logs, { pick: () => "apikey", oauthRun: async () => "{}" });
  eq(logs.includes("scour: rung sonnet via oauth"), true, "missing API key -> oauth once");
  urls = []; logs = [];
  h = await heavy({ OPENCODE_API_KEY: "k1" }, urls, logs, { pick: () => "oauth" });
  eq([h.rung, logs.some(l => l.startsWith("scour: rung sonnet skipped: "))], ["opencode-dsf", true], "both heavy secrets missing -> rung skipped, light carries");
  let rolls = 0; urls = []; logs = [];
  const run3 = makeLadder({ env: { OPENCODE_API_KEY: "k1", ANTHROPIC_API_KEY: "k3" }, fetchFn: poolFetch(urls), log: (s) => logs.push(s), slowMs: -1, clock: () => 0, pick: () => { rolls++; return "oauth"; } });
  await run3([]); await run3([]); await run3([]);
  eq(rolls, 1, "pool is rolled once per run, not per chunk");
  urls = []; logs = [];
  h = await heavy({ OPENCODE_API_KEY: "k1", ANTHROPIC_API_KEY: "k3", SCOUR_HEAVY: "off" }, urls, logs, { pick: () => "oauth" });
  eq([h.rung, urls.some(u => u === ANTHROPIC_URL), logs.some(l => l.includes("heavy rung"))], ["opencode-dsf", false, false], "SCOUR_HEAVY=off: slow primary stays primary, no heavy switch");
  const seenOff = []; let offErr = "";
  try { await makeLadder({ env: { OPENCODE_API_KEY: "k1", ANTHROPIC_API_KEY: "k3", SCOUR_MODEL: "ember", SCOUR_HEAVY: "off" }, fetchFn: async (u, o) => { const m = JSON.parse(o.body).model; seenOff.push(m); return m === "ember" ? { ok: false, status: 503, text: async () => "down" } : chat; }, log: (s) => logs.push(s), slowMs: -1, clock: () => 0, pick: () => "oauth" })([]); } catch (e) { offErr = e.message; }
  eq([offErr.startsWith("every rung failed"), seenOff], [true, ["ember"]], "SCOUR_HEAVY=off: failed primary goes red, no GLM, no sonnet");
  // 10. streamed OpenCode replies (TQ-518FAC): SSE assembly, plain-JSON fallback, truncated/error/empty lies
  const sse = (o) => `data: ${JSON.stringify(o)}\r\n\r\n`;
  const streamBody = [": keep-alive\r\n", sse({ choices: [{ delta: { role: "assistant", content: null } }] }), sse({ choices: [{ delta: { reasoning_content: "think ", reasoning: "drop" } }] }),
    sse({ choices: [{ delta: { reasoning: "more", content: "" } }] }), sse({ choices: [{ delta: { content: '{"ok":' } }] }),
    sse({ choices: [{ delta: { content: " true}" }, finish_reason: "stop" }] }), sse({ choices: [], usage: { prompt_tokens: 10, completion_tokens: 20, completion_tokens_details: { reasoning_tokens: 15 } } }),
    "data: [DONE]\r\n\r\n"].join("");
  const ps = parseChatStream(streamBody);
  eq([ps.content, ps.finish, ps.reasoning, ps.sse, ps.usage.completion_tokens, ps.usage.completion_tokens_details.reasoning_tokens], ['{"ok": true}', "stop", "think more", true, 20, 15], "stream: deltas + CRLF + comments + null/empty deltas + usage chunk assemble into one reply");
  const pj = parseChatStream(reply({ choices: [{ message: { content: "PLAIN", reasoning_content: "p-reason" }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 2 } }));
  eq([pj.content, pj.finish, pj.reasoning, pj.sse], ["PLAIN", "stop", "p-reason", false], "plain JSON fallback: sse=false, parsed as today");
  eq(parseChatStream('data: {"choices":[{"delta":{"content":"a"}}]}\ndata: {"choices":[{"delta":{"content":"b"},"finish_reason":"stop"}]}\ndata: [DONE]\n').content, "ab", "stream deltas without blank-line separators still assemble");
  const rejectMsg = async (fn) => { try { await fn(); return ""; } catch (e) { return String(e.message || e); } };
  eq(await rejectMsg(() => parseChatStream(sse({ choices: [{ delta: { content: "half" } }] }))), "stream ended early: 4 content chars", "truncated stream (no [DONE] / finish_reason) throws");
  eq(await rejectMsg(() => parseChatStream(sse({ choices: [{ delta: { content: "part" } }] }) + sse({ error: { message: "Upstream failed" } }))), "stream error: Upstream failed", "mid-stream error event throws its message");
  const sent = [], logs2 = [];
  const outS = await callOpenCode([], { key: "k-stream-xyz", model: "m-stream", baseUrl: "https://opencode.ai/x", maxTokens: 300000, log: (s) => logs2.push(s),
    fetchFn: async (u, o) => { sent.push(JSON.parse(o.body)); return { ok: true, status: 200, text: async () => streamBody }; } });
  const sline = logs2.find(l => l.startsWith("scour: m-stream stream ")) || "", sfile = sline.split("reasoning_file=")[1] || "";
  eq([outS, sent[0].stream, sent[0].stream_options, /reasoning_chars=10 content_chars=12 reasoning_file=\//.test(sline), fs.readFileSync(sfile, "utf8")],
    ['{"ok": true}', true, { include_usage: true }, true, "think more"], "callOpenCode requests stream + usage, logs reasoning_chars + temp path, returns content");
  let plainBody = "", plogs = [];
  const outP = await callOpenCode([], { key: "k-plain-xyz", model: "m-plain", baseUrl: "https://opencode.ai/x", log: (s) => plogs.push(s),
    fetchFn: async (u, o) => { plainBody = o.body; return { ok: true, status: 200, text: async () => reply({ choices: [{ message: { content: "PLAIN", reasoning_content: "p-reason" }, finish_reason: "stop" }] }) }; } });
  const pline = plogs.find(l => l.startsWith("scour: m-plain stream ")) || "";
  eq([outP, JSON.parse(plainBody).stream, / sse=false reasoning_chars=8 content_chars=5 reasoning_file=/.test(pline)], ["PLAIN", true, true], "callOpenCode falls back on plain JSON and logs sse=false");
  eq(plainBody, JSON.stringify({ model: "m-plain", messages: [], temperature: 0, max_tokens: 300000, reasoning_effort: process.env.SCOUR_EFFORT || EFFORT, stream: true, stream_options: { include_usage: true }, response_format: { type: "json_object" } }), "opencode=true body carries stream fields");
  let falseBody = "";
  await callOpenCode([], { key: "k", model: "m", baseUrl: "https://opencode.ai/x", opencode: false, fetchFn: async (u, o) => { falseBody = o.body; return { ok: true, status: 200, text: async () => reply({ choices: [{ message: { content: "X" } }] }) }; } });
  eq(falseBody, JSON.stringify({ model: "m", messages: [], temperature: 0, max_tokens: 300000, response_format: { type: "json_object" } }), "opencode=false request body is byte-identical to today");
  eq(await rejectMsg(() => callOpenCode([], { key: "secret-key-9", model: "m", baseUrl: "https://opencode.ai/x", fetchFn: async () => ({ ok: true, status: 200, text: async () => sse({ choices: [{ delta: { content: "part" } }] }) + sse({ error: { message: "bad secret-key-9 upstream" } }) }) })),
    "stream error: bad *** upstream", "callOpenCode throws mid-stream error scrubbed of the key");
  eq(await rejectMsg(() => callOpenCode([], { key: "k", model: "m", baseUrl: "https://opencode.ai/x", fetchFn: async () => ({ ok: true, status: 200, text: async () => sse({ choices: [{ delta: { content: "half" } }] }) }) })),
    "stream ended early: 4 content chars", "callOpenCode throws a truncated stream, never returns half content");
  eq(await rejectMsg(() => callOpenCode([], { key: "key-zero-xyz", model: "m", baseUrl: "https://opencode.ai/x", fetchFn: async () => ({ ok: true, status: 200, text: async () => sse({ choices: [{ delta: { role: "assistant" }, finish_reason: "stop" }] }) + "data: [DONE]\r\n\r\n" }) })),
    "API reply has no message content (finish_reason=stop prompt_tokens=? completion_tokens=? reasoning_tokens=?)", "SSE with zero content + finish_reason keeps today's empty-reply error");
  for (const f of [sfile, pline.split("reasoning_file=")[1]]) { try { if (f) fs.unlinkSync(f); } catch {} }
  eq(EXCL.filter(x => /mermaid|fixtures/.test(x)), [":(exclude)api/_mermaid/vendor.mjs", ":(exclude)tests/fixtures/kind-mock/fonts.css"], "only these two whole paths of the diagrams are unread");
  // 11. movers (synthetic shelf list): one kind without a key = 1 item; all named = 0; no mover = 0; a too-big diff still gets the item
  const shelf = (tail) => [`const draw = (box) => { box.innerHTML = '<div id="shelf"><div class="head"></div><div class="card"></div><div class="promo"></div></div>'; };`,
    `function rank(e) {`, `  if (e.classList.contains("head")) return 0;`, `  if (e.classList.contains("card")) return 2;`, `  return ${tail};`, `}`,
    `function place(shelf, el) {`, `  const ref = [...shelf.children].find(x => rank(x) > rank(el));`, `  shelf.insertBefore(el, ref || null);`, `}`,
    `function add(root, el) { const shelf = root.querySelector("#shelf"); place(shelf, el); }`, ""].join("\n");
  const whole = (f, text) => `diff --git a/${f} b/${f}\n--- /dev/null\n+++ b/${f}\n@@ -0,0 +1 @@\n` + text.split("\n").map(l => "+" + l + "\n").join("");
  const movers = (text, f = "client/s/shelf.js") => moverSeeds({ diff: whole(f, text), readFile: () => text, fileList: [f], sha: HEAD });
  const miss = shelf("0"), named = shelf(`e.classList.contains("promo") ? 1 : 0`), found = movers(miss);
  eq(found.map(i => [i.anchor, i.kind, i.source, i.status, /#shelf; child kind \.promo /.test(i.cause)]), [["rank", "mover", "script", "open", true]], "a sorter that misses one kind = 1 item");
  eq(movers(named).length, 0, "every kind named = no item");
  eq(movers("function paint(box) {\n  box.textContent = \"x\";\n}\n").length, 0, "no mover = no item");
  eq(movers(miss, "tests/s.mjs").length, 0, "test files are not asked");
  const bigRun = { ...base, existingText: "", blastJson: { tokens: [], specs: [] }, diff: whole("client/s/shelf.js", miss) + whole("client/s/b.js", "let b;\n"), readFile: (p) => (p === "client/s/shelf.js" ? miss : ""), chunkChars: 100, maxChunks: 1 };
  const big1 = await scour({ ...bigRun, api: async () => { throw new Error("never called"); } });
  eq([big1.ok, big1.stopped, big1.items.map(i => i.kind), parseJsonl(big1.text).items.length], [false, true, ["mover"], 1], "a too-big diff still gets the mover item");
  const fp = toJsonl({ meta: null, items: big1.items.map(i => ({ ...i, status: "false-positive", reason: "promo never moves" })) });
  eq((await scour({ ...bigRun, existingText: fp })).items.map(i => i.status), ["false-positive"], "same function text = stays closed");
  const edited = shelf("9");
  eq((await scour({ ...bigRun, existingText: fp, diff: whole("client/s/shelf.js", edited), readFile: () => edited })).items.map(i => i.status), ["open"], "changed function text = open again");
  const css = "#bar > .a { order: 2; }\n#bar > .b { color: red; }\n";
  eq(movers(css, "client/s/bar.css").map(i => [i.anchor, /\.b /.test(i.cause)]), [["#bar", true]], "css order: the unnamed kind of the container");
  console.log("blast-scour self-test: ok");
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error("blast-scour: " + scrubError(e && e.stack || e)); process.exit(1); });
