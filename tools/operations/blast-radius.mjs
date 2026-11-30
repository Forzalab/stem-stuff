#!/usr/bin/env node
/* BLAST-RADIUS pre-push check (flake-review Part B item 2, TQ-AFBEFD).
   A global design token (a custom property on :root / html, the root font-size) changed in the diff: list every spec / smoke
   that reads it or asserts its OLD literal value, run exactly that list locally, and fail until it is green.
   Why: #778 found the specs of one global change wave by wave in CI (9 test-fix commits); the list was knowable before the push.

   usage: node tools/operations/blast-radius.mjs [--list [--json]] [--base <ref>] [--head <ref>] [--worktree] [--repo <dir>] [--force]
          --list        dry mode: print the spec list (one path per line on stdout, the why on stderr), run nothing
          --json        with --list: ONE JSON object on stdout instead of paths (blast-scour.mjs seeds its items from it):
                        { base, changed, tokens: [{ name, old, now, files }], specs: [{ file, why: [..], hits: [{ token, line, kind, text }] }] }
          (no flag)     list + run: pw specs via `SPECS="..." tests/run-all.sh`, smokes via `node tests/<x>.smoke.mjs`,
                        *.test.mjs via `node --test`. Exit 1 if any fails (or the base ref is missing), 0 if all green or nothing global changed.
          --base <ref>  diff against merge-base(<ref>, head); default origin/main (falls back to main)
          --head <ref>  the pushed tip; default HEAD
          --worktree    diff <base> against the working tree instead of a commit (uncommitted CSS counts)
          --repo <dir>  another checkout (the demo / the self-test); default: the repo this script lives in
          --force       ignore the green stamp (.git/blast-radius-ok) and run again
          --install     opt-in: write .git/hooks/pre-push that runs this script on `git push` (never forced; refuses a foreign hook)
          --uninstall   remove that hook (only if this script wrote it)
          --pre-push    what the hook passes: reads git's ref lines on stdin, checks the tip being pushed
          --self-test   run the built-in fixture check (no git, no browser) and exit
   env:   BLAST_SKIP=1  skip the run with a LOUD warning (exit 0). Use only when you know why; CI still runs everything.

   Global token = a `--name: value` declaration in a rule whose selector is :root or html (+ simple .class / [attr] / :pseudo
   qualifiers, any @media around it), or the `font-size` of html / :root (pseudo token `root-font-size`). Radius, gap, line-height
   and font-scale tokens are all custom properties, so they are covered by name. A token that other tokens read through var() drags
   those along; when root-font-size changes, every rem-valued token is treated as changed too (its px value moved with the root).
   A spec is hit when its text has the token name (--name), or an OLD literal value of it (e.g. 22.5) on a line that talks about a
   size / radius / gap. Literals 0 and 1 are never searched. Spec files = tracked *.pw.* / *.smoke.mjs / *.test.mjs under tests/
   (and *_smoke.mjs elsewhere); a tests/lib helper that names a token drags every spec that imports it. Specs edited in the diff
   itself run too. Directive 23: this is a pre-push helper, not a regression test; its only test is --self-test. */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOOK_MARK = "# blast-radius-hook (tools/operations/blast-radius.mjs)";
const ROOT_FS = "root-font-size";

/* == §css == global custom properties out of a stylesheet (pure) == */

// Strip comments, then walk the text. Returns [{ prop, value, selector, media, global, rootFont }] for every declaration
// that is a custom property (any selector) or the font-size of html / :root.
const GLOBAL_PART = /^(:root|html)([.[:#][^\s>+~]*)*$/;
const ROOT_PART = /^(:root|html)([.[:#][^\s>+~]*)*$/;
export function parseDecls(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out = [], stack = [];   // stack: { head, at }
  let buf = "", paren = 0, quote = "";
  const flushDecl = () => {
    const t = buf.trim(); buf = "";
    const top = stack[stack.length - 1];
    if (!t || !top || top.at) return;
    const i = t.indexOf(":"); if (i < 1) return;
    const prop = t.slice(0, i).trim(), value = t.slice(i + 1).replace(/\s*!important\s*$/i, "").replace(/\s+/g, " ").trim();
    const parts = splitTop(top.head);
    const global = parts.some(p => GLOBAL_PART.test(p));
    const media = stack.filter(s => s.at).map(s => s.head.replace(/\s+/g, " ")).join(" ");
    if (prop.startsWith("--")) out.push({ prop, value, selector: top.head, media, global, rootFont: false });
    else if (prop === "font-size" && parts.some(p => ROOT_PART.test(p))) out.push({ prop: ROOT_FS, value, selector: top.head, media, global: true, rootFont: true });
  };
  for (let k = 0; k < css.length; k++) {
    const c = css[k];
    if (quote) { buf += c; if (c === quote && css[k - 1] !== "\\") quote = ""; continue; }
    if (c === '"' || c === "'") { quote = c; buf += c; continue; }
    if (c === "(") paren++; else if (c === ")") paren = Math.max(0, paren - 1);
    if (paren > 0) { buf += c; continue; }
    if (c === "{") { const head = buf.trim().replace(/\s+/g, " "); buf = ""; stack.push({ head, at: head.startsWith("@") }); }
    else if (c === "}") { flushDecl(); stack.pop(); }
    else if (c === ";") flushDecl();
    else buf += c;
  }
  return out;
}

function splitTop(sel) {   // split a selector list on top-level commas
  const parts = []; let d = 0, cur = "";
  for (const c of sel) {
    if (c === "(" || c === "[") d++; else if (c === ")" || c === "]") d--;
    if (c === "," && d === 0) { parts.push(cur.trim()); cur = ""; } else cur += c;
  }
  parts.push(cur.trim());
  return parts.filter(Boolean);
}

// Global entries of one sheet as Map prop -> sorted unique "media | selector | value" strings.
export function globalMap(css) {
  const m = new Map();
  for (const d of parseDecls(css)) {
    if (!d.global) continue;
    const key = `${d.media ? d.media + " | " : ""}${d.selector} | ${d.value}`;
    if (!m.has(d.prop)) m.set(d.prop, new Set());
    m.get(d.prop).add(key);
  }
  return m;
}

const valOf = (entry) => entry.slice(entry.lastIndexOf(" | ") + 3);

// oldCss / newCss: text ("" when the file is new / deleted). Returns [{ name, old: [value], now: [value] }] for every global prop whose entries differ.
export function changedTokens(oldCss, newCss) {
  const a = globalMap(oldCss), b = globalMap(newCss), out = [];
  for (const name of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(name) || new Set(), y = b.get(name) || new Set();
    const same = x.size === y.size && [...x].every(e => y.has(e));
    if (same) continue;
    out.push({ name, old: [...x].filter(e => !y.has(e)).map(valOf), now: [...y].filter(e => !x.has(e)).map(valOf), allOld: [...x].map(valOf) });
  }
  return out;
}

/* == §closure == var() dependents + rem-derived tokens (pure) == */

// decls: [{ prop, value }] from the whole tree. Returns names that read any name in `seed` through var(), transitively.
export function dependents(seed, decls) {
  const reads = new Map();   // name -> Set of props that read it
  for (const d of decls) {
    if (!d.prop.startsWith("--")) continue;
    for (const m of d.value.matchAll(/var\(\s*(--[\w-]+)/g)) {
      if (!reads.has(m[1])) reads.set(m[1], new Set());
      reads.get(m[1]).add(d.prop);
    }
  }
  const seen = new Map();   // dependent -> the token it came through
  const q = [...seed];
  while (q.length) {
    const t = q.shift();
    for (const dep of reads.get(t) || []) if (!seen.has(dep) && !seed.includes(dep)) { seen.set(dep, t); q.push(dep); }
  }
  return seen;
}

export function remTokens(decls) {   // global custom props whose value is in rem: they move when the root font-size moves
  return [...new Set(decls.filter(d => d.global && d.prop.startsWith("--") && /\d(\.\d+)?rem\b/.test(d.value)).map(d => d.prop))];
}

/* == §match == which specs read a token (pure) == */

const SIZE_WORDS = /radius|gap|font|size|line|lh\b|height|width|padd|margin|inset|border|round|corner|space|offset|\brem\b|\btop\b|\bleft\b|\bright\b|\bbottom\b|\bpx\b/i;
const NAME_WORD = { r: "radius|round|corner", s: "gap|space", fs: "font|size", lh: "line", w: "width|weight", h: "height", pad: "pad", gut: "gutter|gap", t: "font|size", k: "corner" };
const ROOT_PATTERNS = [/fontSize[^\n]*documentElement|documentElement[^\n]*fontSize/, /getComputedStyle\(\s*(document\.)?documentElement/, /\/\s*16\b|\*\s*16\b/, /\brem\b/, /\brootPx\b/];

// Old literal values worth searching: a bare number with an optional unit, not 0 / 1.
export function literalOf(v) {
  const m = /^-?(\d+\.?\d*|\.\d+)(px|rem|em|%)?$/.exec(v.trim());
  if (!m) return null;
  const n = parseFloat(m[1]);
  if (!(n > 1) || /^100(%)?$/.test(m[1] + (m[2] || ""))) return null;
  return { num: m[1], unit: m[2] || "" };
}

// A bare literal, or the unit numbers inside calc / max / min / clamp (calc(18px * var(--r-k)) -> 18px): those are the values a spec asserts.
export function literalsIn(v) {
  const one = literalOf(v);
  if (one) return [one];
  if (!/^(calc|max|min|clamp)\(/.test(v.trim())) return [];
  return [...v.matchAll(/(?<![\w.-])(\d+\.?\d*|\.\d+)(px|rem)\b/g)].map(m => literalOf(m[0])).filter(Boolean);
}

function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

// text: a spec file's text. term: { name, old: [value] }. Returns [{ line, kind, text }] (kind: "name" | "literal" | "root").
export function hitsIn(text, term) {
  const hits = [], lines = text.split("\n");
  if (term.name === ROOT_FS) {
    lines.forEach((l, i) => { if (ROOT_PATTERNS.some(r => r.test(l))) hits.push({ line: i + 1, kind: "root", text: l.trim().slice(0, 110) }); });
    return hits;
  }
  const nameRe = new RegExp(esc(term.name) + "(?![\\w-])");
  // a literal (16, 22.5) is everywhere: the line must also speak the token's own language (its name parts, r -> radius, fs -> font ...)
  const segs = term.name.replace(/^--/, "").split("-");
  const words = [...segs.map(w => NAME_WORD[w]), ...segs.filter(w => w.length >= 3 && !/^\d+$/.test(w))].filter(Boolean).join("|");
  const wordRe = words ? new RegExp(words, "i") : null;
  const lits = [...new Set((term.old || []).flatMap(literalsIn).map(l => l.num + "|" + l.unit))].map(s => {
    const [num, unit] = s.split("|"); return new RegExp("(?<![\\w.-])" + esc(num) + (unit ? "(?:" + esc(unit) + ")?" : "") + "(?![\\w.])");
  });
  lines.forEach((l, i) => {
    if (nameRe.test(l)) hits.push({ line: i + 1, kind: "name", text: l.trim().slice(0, 110) });
    else if (lits.length && (wordRe ? wordRe.test(l) : SIZE_WORDS.test(l)) && lits.some(r => r.test(l))) hits.push({ line: i + 1, kind: "literal", text: l.trim().slice(0, 110) });
  });
  return hits;
}

const isSpec = (f) => /(^|\/)tests\/.*\.(pw|smoke|test)\.(mjs|js)$/.test(f) || /[._]smoke\.mjs$/.test(f) || /\.pw\.(mjs|js)$/.test(f);
const isCss = (f) => /^client\/.*\.css$/.test(f) && !f.startsWith("client/vendor/");

// files: { path: text } of every spec + tests/lib helper. terms: [{ name, old, via }]. editedSpecs: spec paths edited in the diff.
// Returns Map specPath -> [reason strings] (insertion = sorted by path).
export function blastList(files, terms, editedSpecs = []) {
  const why = new Map();
  const add = (f, r) => { if (!why.has(f)) why.set(f, []); if (!why.get(f).includes(r)) why.get(f).push(r); };
  const specPaths = Object.keys(files).filter(isSpec).sort();
  const libPaths = Object.keys(files).filter(f => /(^|\/)tests\/lib\//.test(f) && !isSpec(f));
  for (const t of terms) {
    const tag = (h) => `${t.name}${t.via ? " (via " + t.via + ")" : ""} ${h.kind} L${h.line}`;
    for (const f of specPaths) { const h = hitsIn(files[f], t); if (h.length) add(f, tag(h[0]) + (h.length > 1 ? ` +${h.length - 1}` : "")); }
    for (const lib of libPaths) {
      const h = hitsIn(files[lib], t); if (!h.length) continue;
      const base = path.basename(lib).replace(/\.m?js$/, "");
      const imp = new RegExp("lib/" + esc(base) + "(\\.m?js)?[\"']");
      for (const f of specPaths) if (imp.test(files[f])) add(f, `${t.name} via helper ${path.basename(lib)}`);
    }
  }
  if (why.size || terms.length) for (const f of editedSpecs) if (isSpec(f)) add(f, "edited in this diff");
  return new Map([...why.entries()].sort((a, b) => a[0].localeCompare(b[0])));
}

/* == §units == spec path -> what to run (pure) == */

// partsOf: Map specName -> [part names] (from run-all.sh PART_ENV). Returns [{ kind: "pw"|"smoke"|"node", name, cmd }] deduped.
export function unitsFor(specs, partsOf = new Map()) {
  const out = [];
  for (const f of specs) {
    const b = path.basename(f);
    let m;
    if ((m = /^(.+)\.pw\.(mjs|js)$/.exec(b)) && /(^|\/)tests\/[^/]+$/.test(f)) {
      const parts = partsOf.get(m[1]);
      for (const n of parts && parts.length ? parts : [m[1]]) out.push({ kind: "pw", name: n, file: f });
    } else if (/\.smoke\.mjs$|_smoke\.mjs$/.test(b)) out.push({ kind: "smoke", name: b, file: f });
    else if (/\.test\.(mjs|js)$/.test(b)) out.push({ kind: "node", name: b, file: f });
    else out.push({ kind: "smoke", name: b, file: f });
  }
  return out;
}

export function partsFromRunAll(text) {
  const m = new Map();
  for (const x of text.matchAll(/^\s*\[([A-Za-z0-9_-]+)@([A-Za-z0-9_-]+)\]=/gm)) {
    if (!m.has(x[1])) m.set(x[1], []);
    m.get(x[1]).push(`${x[1]}@${x[2]}`);
  }
  return m;
}

/* == §git == reading the tree == */

function git(repo, args, opt = {}) {
  const r = spawnSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 1 << 28, ...opt });
  return { ok: r.status === 0, out: r.stdout || "", err: r.stderr || "" };
}

function readMany(repo, ref, paths) {   // { path: text } at <ref> (or the working tree when ref === null)
  const res = {};
  if (ref === null) { for (const p of paths) { try { res[p] = fs.readFileSync(path.join(repo, p), "utf8"); } catch { res[p] = ""; } } return res; }
  if (!paths.length) return res;
  const r = spawnSync("git", ["-C", repo, "cat-file", "--batch"], { input: paths.map(p => `${ref}:${p}\n`).join(""), maxBuffer: 1 << 29 });
  const buf = r.stdout; let pos = 0;
  for (const p of paths) {
    const nl = buf.indexOf(10, pos); const head = buf.slice(pos, nl).toString();
    pos = nl + 1;
    if (/ missing$/.test(head)) { res[p] = ""; continue; }
    const size = parseInt(head.split(" ")[2], 10);
    res[p] = buf.slice(pos, pos + size).toString("utf8"); pos += size + 1;
  }
  return res;
}

function resolveBase(repo, base, head) {
  const cands = base ? [base] : ["origin/main", "main"];
  for (const c of cands) {
    if (!git(repo, ["rev-parse", "--verify", "-q", c + "^{commit}"]).ok) continue;
    const mb = git(repo, ["merge-base", c, head ?? "HEAD"]);
    if (mb.ok) return { ref: c, sha: mb.out.trim() };
  }
  return null;
}

// The whole analysis, no side effects. Returns { tokens, terms, list: Map, units, notes }.
export function analyse({ repo, base, head = "HEAD", worktree = false }) {
  const b = resolveBase(repo, base, head);
  if (!b) throw new Error(`no base ref (${base || "origin/main or main"}) found; fetch it, or pass --base <ref>`);
  const newRef = worktree ? null : head;
  const diff = git(repo, worktree ? ["diff", "--name-only", "--diff-filter=ACMRTD", b.sha] : ["diff", "--name-only", "--diff-filter=ACMRTD", b.sha, head]);
  if (!diff.ok) throw new Error("git diff failed: " + diff.err.trim());
  const changed = diff.out.split("\n").filter(Boolean);
  const cssChanged = changed.filter(isCss);
  const oldCss = readMany(repo, b.sha, cssChanged), newCss = readMany(repo, newRef, cssChanged);
  const tokens = [];
  for (const f of cssChanged) for (const t of changedTokens(oldCss[f], newCss[f])) {
    const hit = tokens.find(x => x.name === t.name);
    if (hit) { hit.old.push(...t.old); hit.now.push(...t.now); hit.files.push(f); } else tokens.push({ ...t, files: [f] });
  }
  const notes = [];
  if (!tokens.length) return { base: b, changed, tokens, terms: [], list: new Map(), units: [], notes };
  // the tree's custom properties, for var() dependents and rem tokens
  const lsAll = worktree ? git(repo, ["ls-files"]) : git(repo, ["ls-tree", "-r", "--name-only", head]);
  const all = lsAll.out.split("\n").filter(Boolean);
  const cssAll = all.filter(isCss), cssText = readMany(repo, newRef, cssAll);
  const decls = cssAll.flatMap(f => parseDecls(cssText[f]));
  const names = tokens.map(t => t.name);
  const terms = tokens.map(t => ({ name: t.name, old: t.old.length ? t.old : t.allOld }));
  const dep = dependents(names.filter(n => n.startsWith("--")), decls);
  for (const [d, via] of dep) terms.push({ name: d, old: [], via });
  if (names.includes(ROOT_FS)) {
    const have = new Set(terms.map(t => t.name));
    for (const r of remTokens(decls)) if (!have.has(r)) { terms.push({ name: r, old: [], via: ROOT_FS }); have.add(r); }
    for (const [d, via] of dependents(remTokens(decls), decls)) if (!have.has(d)) { terms.push({ name: d, old: [], via }); have.add(d); }
  }
  const specFiles = all.filter(f => isSpec(f) || /(^|\/)tests\/lib\/.*\.m?js$/.test(f));
  const files = readMany(repo, newRef, specFiles);
  const list = blastList(files, terms, changed.filter(f => isSpec(f) && files[f] !== undefined && files[f] !== ""));
  let parts = new Map();
  try { parts = partsFromRunAll(readMany(repo, newRef, ["tests/run-all.sh"])["tests/run-all.sh"]); } catch { /* no parts table */ }
  return { base: b, changed, tokens, terms, list, files, units: unitsFor([...list.keys()], parts), notes };
}

// --list --json payload: the listed specs with their per-token line hits (up to 5 per token; a helper-only spec has none).
export function listJson(a) {
  const specs = [...a.list].map(([file, why]) => {
    const hits = [];
    for (const t of a.terms) for (const h of hitsIn(a.files[file] || "", t).slice(0, 5)) hits.push({ token: t.name, line: h.line, kind: h.kind, text: h.text });
    return { file, why, hits };
  });
  return { base: a.base, changed: a.changed, tokens: a.tokens.map(t => ({ name: t.name, old: t.old, now: t.now, files: [...new Set(t.files)] })), specs };
}

/* == §run == */

function report(a, out = process.stderr) {
  const w = (s) => out.write(s + "\n");
  w(`blast-radius: base ${a.base.ref} @ ${a.base.sha.slice(0, 9)}; ${a.changed.length} file(s) changed`);
  if (!a.tokens.length) { w("blast-radius: no global token changed (custom property on :root / html, root font-size). Nothing to run."); return; }
  for (const t of a.tokens) w(`  token ${t.name}: ${t.old.length ? t.old.join(" ; ") : "(none)"}  ->  ${t.now.length ? t.now.join(" ; ") : "(removed)"}   [${[...new Set(t.files)].join(", ")}]`);
  const via = a.terms.filter(t => t.via);
  if (via.length) w(`  also affected through var() / rem: ${via.map(t => t.name).join(" ")}`);
  w(`blast-radius: ${a.list.size} spec(s) read a changed token:`);
  for (const [f, rs] of a.list) w(`  ${f}   <- ${rs.slice(0, 3).join("; ")}${rs.length > 3 ? ` (+${rs.length - 3})` : ""}`);
}

function runUnits(repo, units) {
  const bad = [];
  const sh = (label, cmd, args, env = {}) => {
    console.error(`\n== blast-radius: ${label} ==`);
    const t = Date.now(), r = spawnSync(cmd, args, { cwd: repo, stdio: "inherit", env: { ...process.env, ...env } });
    const ok = r.status === 0;
    console.error(`${ok ? "ok  " : "FAIL"} ${label} (${((Date.now() - t) / 1e3).toFixed(1)} s)`);
    if (!ok) bad.push(label);
  };
  const pw = units.filter(u => u.kind === "pw").map(u => u.name);
  if (pw.length) sh(`tests/run-all.sh SPECS="${pw.join(" ")}"`, "bash", ["tests/run-all.sh"], { SPECS: pw.join(" ") });
  for (const u of units.filter(u => u.kind === "smoke")) sh(`node ${u.file}`, process.execPath, [u.file]);
  for (const u of units.filter(u => u.kind === "node")) sh(`node --test ${u.file}`, process.execPath, ["--test", u.file]);
  return bad;
}

function loudSkip() {
  const bar = "!".repeat(78);
  console.error([bar, "!! BLAST_SKIP=1: the blast-radius check is SKIPPED. A changed global token may break specs you did not run.", "!! CI will find them one wave at a time (see #778). You own the red CI that follows.", bar].join("\n"));
}

/* == §hook == opt-in installer == */

function hookPath(repo) {
  const r = git(repo, ["rev-parse", "--git-path", "hooks/pre-push"]);
  if (!r.ok) throw new Error("not a git repo: " + r.err.trim());
  return path.resolve(repo, r.out.trim());
}
function install(repo, remove) {
  const p = hookPath(repo), mine = fs.existsSync(p) && fs.readFileSync(p, "utf8").includes(HOOK_MARK);
  if (remove) { if (mine) { fs.unlinkSync(p); console.log("removed " + p); } else console.log("no blast-radius hook at " + p); return 0; }
  if (fs.existsSync(p) && !mine) { console.error(`${p} exists and is not ours; not overwriting. Add this line to it by hand:\n  node "$(git rev-parse --show-toplevel)/tools/operations/blast-radius.mjs" --pre-push "$@"`); return 1; }
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, `#!/usr/bin/env bash\n${HOOK_MARK}\n# opt-in; remove with: node tools/operations/blast-radius.mjs --uninstall.  BLAST_SKIP=1 git push  skips it (loudly).\nexec node "$(git rev-parse --show-toplevel)/tools/operations/blast-radius.mjs" --pre-push "$@"\n`, { mode: 0o755 });
  console.log(`installed ${p}\n(opt-in, local to this clone; \`git push\` now runs the blast-radius check. Undo: --uninstall)`);
  return 0;
}

/* == §self-test == fixture only: no git, no browser == */

function selfTest() {
  const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) { console.error(`self-test FAIL ${m}\n  got  ${JSON.stringify(a)}\n  want ${JSON.stringify(b)}`); process.exit(1); } };
  const oldCss = `/* c */ :root { --r-card: 18px; --gap: 8px; --key-r-out: var(--r-card); --pad: 1rem; }
    html { font-size: 100%; } .card { --r-card: 3px; }
    @media (min-width: 1080px) { :root { --z: 1; } }`;
  const newCss = `:root { --r-card: 22.5px; --gap: 8px; --key-r-out: var(--r-card); --pad: 1rem; }
    html { font-size: clamp(100%, 1vw, 110%); } .card { --r-card: 9px; }
    @media (min-width: 1080px) { :root { --z: 1; } }`;
  const ch = changedTokens(oldCss, newCss);
  eq(ch.map(t => t.name).sort(), ["--r-card", ROOT_FS], "only global changes count (.card scope and unchanged tokens ignored)");
  eq(ch.find(t => t.name === "--r-card").old, ["18px"], "old literal captured");
  eq(dependents(["--r-card"], parseDecls(newCss)).get("--key-r-out"), "--r-card", "var() dependent found");
  eq(remTokens(parseDecls(newCss)), ["--pad"], "rem-valued global token");
  eq(literalOf("22.5px"), { num: "22.5", unit: "px" }, "literal"); eq(literalsIn("calc(18px * var(--r-k))"), [{ num: "18", unit: "px" }], "number inside calc"); eq(literalOf("1"), null, "1 is never searched"); eq(literalOf("var(--a)"), null, "var is no literal");
  const files = {
    "tests/a.pw.mjs": "const r = await tok(p, '--key-r-out'); expect(r)",
    "tests/b.smoke.mjs": "assert.equal(cs.borderRadius, '18px'); // key radius",
    "tests/c.pw.mjs": "await page.waitForTimeout(10); const n = 18; // unrelated count",
    "tests/d.pw.mjs": "import { x } from './lib/probe.mjs'; run(x)",
    "tests/lib/probe.mjs": "export const x = () => getComputedStyle(el).getPropertyValue('--r-card')",
    "tests/e.pw.mjs": "const fs = getComputedStyle(document.documentElement).fontSize",
    "tests/f.test.mjs": "assert(1)",
  };
  const terms = [{ name: "--r-card", old: ["18px"] }, { name: "--key-r-out", old: [], via: "--r-card" }];
  eq([...blastList(files, terms).keys()], ["tests/a.pw.mjs", "tests/b.smoke.mjs", "tests/d.pw.mjs"], "name hit, old-literal hit, helper-import hit; the unrelated 18 is not");
  eq([...blastList(files, [{ name: ROOT_FS, old: [] }]).keys()], ["tests/e.pw.mjs"], "root font-size patterns");
  eq([...blastList(files, [], ["tests/f.test.mjs"]).keys()], [], "no token = nothing runs, even for an edited spec");
  eq([...blastList(files, terms, ["tests/f.test.mjs"]).keys()].includes("tests/f.test.mjs"), true, "an edited spec rides along when a token changed");
  eq(unitsFor(["tests/a.pw.mjs", "tests/b.smoke.mjs", "tests/f.test.mjs", "tests/x.pw.mjs"], new Map([["x", ["x@1", "x@2"]]])).map(u => u.kind + ":" + u.name), ["pw:a", "smoke:b.smoke.mjs", "node:f.test.mjs", "pw:x@1", "pw:x@2"], "run units + parts");
  const lj = listJson({ base: { ref: "main", sha: "x" }, changed: ["a.css"], tokens: [{ name: "--r-card", old: ["18px"], now: ["22.5px"], files: ["a.css", "a.css"] }], terms, files, list: blastList(files, terms) });
  eq(lj.specs.map(s => s.file), ["tests/a.pw.mjs", "tests/b.smoke.mjs", "tests/d.pw.mjs"], "--json lists the same specs");
  eq(lj.specs[0].hits[0].token, "--key-r-out", "--json carries the per-token hit"); eq(lj.tokens[0].files, ["a.css"], "--json dedups token files");
  console.log("blast-radius self-test: ok");
  return 0;
}

/* == §main == */

function main(argv) {
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const has = (k) => argv.includes(k);
  const repo = path.resolve(arg("--repo") || path.join(HERE, "../.."));
  if (has("--self-test")) return selfTest();
  if (has("--install") || has("--uninstall")) return install(repo, has("--uninstall"));
  const list = has("--list");
  let head = arg("--head") || "HEAD";
  if (has("--pre-push")) {   // git passes: <local ref> <local sha> <remote ref> <remote sha> per pushed ref, on stdin
    let lines = [];
    try { lines = fs.readFileSync(0, "utf8").split("\n").filter(Boolean); } catch { /* no stdin */ }
    const tips = lines.map(l => l.split(" ")).filter(p => p[1] && !/^0+$/.test(p[1]) && !/\/main$/.test(p[0]));
    if (lines.length && !tips.length) return 0;   // a delete or a push of main: nothing to check here
    if (tips.length) head = tips[0][1];
  }
  if (!list && process.env.BLAST_SKIP === "1") { loudSkip(); return 0; }
  let a;
  try { a = analyse({ repo, base: arg("--base"), head, worktree: has("--worktree") }); }
  catch (e) { console.error("blast-radius: " + e.message + "\n(BLAST_SKIP=1 skips this check, loudly)"); return list ? 2 : 1; }
  report(a);
  if (list && has("--json")) { console.log(JSON.stringify(listJson(a))); return 0; }
  if (list) { for (const f of a.list.keys()) console.log(f); return 0; }
  if (!a.units.length) { console.error("blast-radius: nothing to run."); return 0; }
  const stampFile = path.join(repo, git(repo, ["rev-parse", "--git-path", "blast-radius-ok"]).out.trim());
  const tree = has("--worktree") ? "" : git(repo, ["rev-parse", head + "^{tree}"]).out.trim();
  const key = tree + " " + a.units.map(u => u.name).join(",");
  if (tree && !has("--force") && fs.existsSync(stampFile) && fs.readFileSync(stampFile, "utf8").trim() === key) {
    console.error("blast-radius: this tree already passed this list (stamp in .git; --force reruns). OK."); return 0;
  }
  const bad = runUnits(repo, a.units);
  if (bad.length) {
    console.error(`\nblast-radius: BLOCKED. ${bad.length} of the listed run(s) failed:\n  ${bad.join("\n  ")}\nFix them (never loosen a test), or BLAST_SKIP=1 to push anyway (loud).`);
    return 1;
  }
  if (tree) { try { fs.writeFileSync(stampFile, key + "\n"); } catch { /* stamp is a convenience */ } }
  console.error(`\nblast-radius: all ${a.units.length} listed run(s) green. OK to push.`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
