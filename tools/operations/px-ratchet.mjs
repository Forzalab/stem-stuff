#!/usr/bin/env node
/* px ratchet (Tony Dec 28 2026): no NEW px in CSS code, nor written by JS (Jan 1 2027). px does not follow the root text size, so zoomed text breaks the layout.
   Covers client/**\/*.css (not client/vendor) and the <style> blocks of index.html + client/**\/*.html. Comments are free.
   tests/px-baseline.json lists every px declaration that is still there, per file, with its count. A px declaration (or @media line) that is not
   in the list, or stands there more often than the list says, is red. No exceptions: a line = var(--bw), a corner = % or rem, 0px = 0rem.
   JS = client/**\/*.js + *.mjs (not client/vendor): a literal px in a string, `${12}px` and = 12 + "px" are red; listed by the px plus up to 30 signs
   before it. Free: comments, a value glued to px (`${n}px`, offset + 12 + "px": a measurement), matchMedia / font / CSS.supports probe texts.
   Known gap: a number constant glued to px (const S = 20; S + "px") is not chased.
   usage: node tools/operations/px-ratchet.mjs            check: exit 1 + file:line for each new px
          node tools/operations/px-ratchet.mjs --write    shrink the list after px were removed; it never adds one
          --root <dir>  another tree (the unit test uses a temp copy) */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PX = /(?<![\w#-])[-+]?(?:\d+\.?\d*|\.\d+)px(?![\w-])/gi;
const blank = (s) => s.replace(/[^\n]/g, " ");

// [{ text, line }] of every declaration or at-rule / selector head that holds a px value; strings, url() and brackets are kept whole
export function pxOf(css) {
  const out = [], n = css.length;
  let buf = "", line = 1, start = 1, depth = 0;
  const flush = () => {
    const text = buf.replace(/\s+/g, " ").trim();
    if (text.match(PX)) out.push({ text, line: start });
    buf = "";
  };
  for (let i = 0; i < n; i++) {
    const c = css[i];
    if (c === "/" && css[i + 1] === "*") {                                  // a comment: free
      const e = css.indexOf("*/", i + 2), end = e < 0 ? n : e + 2;
      line += css.slice(i, end).split("\n").length - 1; buf += " "; i = end - 1; continue;
    }
    if (c === '"' || c === "'") {                                          // a string: whole, a brace or /* in it means nothing
      let j = i + 1; while (j < n && css[j] !== c && css[j] !== "\n") j += css[j] === "\\" ? 2 : 1;
      if (!buf.trim()) start = line;
      buf += css.slice(i, j + 1); line += css.slice(i, j + 1).split("\n").length - 1; i = j; continue;
    }
    if (c === "(") depth++; else if (c === ")") depth = Math.max(0, depth - 1);
    if (c === "{" || c === "}" || (c === ";" && !depth)) { flush(); depth = 0; continue; }
    if (!buf.trim() && c.trim()) start = line;
    buf += c;
    if (c === "\n") line++;
  }
  flush();
  return out;
}

// the CSS inside <style> of a page, on its own lines
export function styleOf(html) {
  let out = "", at = 0;
  html = html.replace(/<!--[\s\S]*?-->/g, blank);
  for (const m of html.matchAll(/(<style\b[^>]*>)([\s\S]*?)<\/style\s*>/gi)) {
    const from = m.index + m[1].length;
    out += blank(html.slice(at, from)) + m[2] + ";"; at = from + m[2].length;
  }
  return out;
}

const NUM = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)`;
const GLUED = [new RegExp(String.raw`\$\{\s*${NUM}\s*\}px(?![\w-])`, "gi"), new RegExp(String.raw`(?<![=!<>+*/-])=\s*${NUM}\s*\+\s*["'\x60]px(?![\w-])`, "gi")];

// [[start, end, "s" | "c"]]: the insides of the strings (a template is cut at each ${}) and the comments of a JS file
function spansOf(src) {
  const out = [], holes = [], n = src.length;
  let i = 0, depth = 0, last = "";
  const fail = (what) => { throw new Error(`cannot read the ${what} at line ${src.slice(0, i).split("\n").length}`); };
  const str = (q) => {
    const from = i;
    for (; i < n; i++) {
      const c = src[i];
      if (c === "\\") { i++; continue; }
      if (c === q) { out.push([from, i++, "s"]); last = "a"; return; }
      if (q === "`" && c === "$" && src[i + 1] === "{") { out.push([from, i, "s"]); i += 2; holes.push(depth++); last = "{"; return; }
      if (q !== "`" && c === "\n") break;
    }
    fail("string");
  };
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === "/" && (d === "/" || d === "*")) {
      const e = src.indexOf(d === "/" ? "\n" : "*/", i + 2), end = e < 0 ? n : e + (d === "/" ? 0 : 2);
      out.push([i, end, "c"]); i = end; continue;
    }
    if (c === '"' || c === "'" || c === "`") { i++; str(c); continue; }
    const before = src.slice(Math.max(0, i - 12), i);
    if (c === "/" && !/(\+\+|--)\s*$/.test(before) && (!last || /[(,=:[!&|?{};+\-*%<>~^]/.test(last) || /(?<![\w$.])(return|typeof|case|throw|else|do|in|of|void|delete|yield|await)\s*$/.test(before))) {
      let set = false;                                                   // a regex literal: a quote in it opens no string
      for (i++; i < n && (set || src[i] !== "/"); i++) {
        if (src[i] === "\\") i++; else if (src[i] === "[") set = true; else if (src[i] === "]") set = false; else if (src[i] === "\n") fail("regex");
      }
      i++; last = "a"; continue;
    }
    if (c === "{") depth++;
    if (c === "}") { depth--; if (holes.length && depth === holes.at(-1)) { holes.pop(); i++; str("`"); continue; } }
    if (c.trim()) last = c;
    i++;
  }
  return out;
}

// [{ text, line }] of every literal px in a JS file; text = the px plus up to 30 signs before it on its line
export function pxOfJs(js) {
  const spans = spansOf(js), at = (i) => spans.find(([a, b]) => i >= a && i < b), hits = [];
  for (const m of js.matchAll(PX)) {
    const s = at(m.index);
    if (s?.[2] !== "s") continue;
    const probe = /(matchMedia|fonts\.load|fonts\.check|CSS\.supports)\s*\([^()]*$/.test(js.slice(Math.max(0, s[0] - 60), s[0]))
      || /^\(m(ax|in)-(width|height)/.test(js.slice(s[0], s[1])) || js.slice(s[0], s[1]).includes("KaTeX_");
    if (!probe) hits.push(m);
  }
  for (const re of GLUED) for (const m of js.matchAll(re)) if (at(m.index)?.[2] !== "c") hits.push(m);
  return hits.sort((a, b) => a.index - b.index).map((m) => {
    const head = js.slice(js.lastIndexOf("\n", m.index - 1) + 1, m.index).replace(/\s+/g, " ").trimStart().slice(-30);
    return { text: (head + m[0]).trim(), line: js.slice(0, m.index).split("\n").length };
  });
}

export function files(root) {
  const out = [];
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const r = `${rel}/${e.name}`;
      if (e.isDirectory()) { if (e.name !== "node_modules" && r !== "client/vendor") walk(r); }
      else if (/\.(css|html|m?js)$/.test(e.name)) out.push(r);
    }
  };
  walk("client");
  if (fs.existsSync(path.join(root, "index.html"))) out.push("index.html");
  return out.sort();
}

// { file: { "width: 12px": [line, line] } }
export function scan(root) {
  const out = {};
  for (const f of files(root)) {
    const src = fs.readFileSync(path.join(root, f), "utf8"), m = Object.create(null);
    let found;
    try { found = /js$/.test(f) ? pxOfJs(src) : pxOf(f.endsWith(".html") ? styleOf(src) : src); }
    catch (e) { throw new Error(`${f}: ${e.message}`); }
    for (const { text, line } of found) (m[text] ||= []).push(line);
    if (Object.keys(m).length) out[f] = m;
  }
  return out;
}

export function news(base, now) {
  const out = [];
  for (const [file, m] of Object.entries(now)) for (const [text, lines] of Object.entries(m)) {
    const was = base[file]?.[text] ?? 0;
    if (lines.length > was) out.push({ file, text, lines, extra: lines.length - was });
  }
  return out;
}

const rem = (px) => `${px} = ${+(parseFloat(px) / 16).toFixed(4)}rem`;
const count = (b) => Object.values(b).reduce((a, m) => a + Object.values(m).reduce((x, y) => x + y, 0), 0);

function main(argv) {
  const at = argv.indexOf("--root");
  const root = at >= 0 ? path.resolve(argv[at + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const file = path.join(root, "tests", "px-baseline.json");
  if (!fs.existsSync(file)) { console.error(`px ratchet: no list at ${file}`); return 2; }
  const base = JSON.parse(fs.readFileSync(file, "utf8")), now = scan(root);
  if (argv.includes("--write")) {
    const next = {};
    for (const [f, m] of Object.entries(base)) for (const [t, c] of Object.entries(m)) {
      const left = Math.min(c, now[f]?.[t]?.length ?? 0);
      if (left) (next[f] ||= {})[t] = left;
    }
    fs.writeFileSync(file, JSON.stringify(next, null, 1) + "\n");
    console.log(`px ratchet: list ${count(base)} -> ${count(next)}`);
  }
  const bad = news(base, now);
  for (const b of bad) console.error(`px ratchet: ${b.lines.map((l) => `${b.file}:${l}`).join(" or ")}  ${b.text.slice(0, 160)}  (${b.extra} new; ${[...new Set(/js$/.test(b.file) ? [`${b.text.match(/((?:\d+\.?\d*|\.\d+))(?:\}|\s*\+\s*["'`])?px$/i)[1]}px`] : b.text.match(PX))].map(rem).join(", ")})`);
  if (bad.length) { console.error("px ratchet: RED. px does not follow the text size; use rem, em or % (a CSS line = var(--bw))"); return 1; }
  const total = Object.values(now).reduce((a, m) => a + Object.values(m).reduce((x, y) => x + y.length, 0), 0);
  console.log(`px ratchet: ok, no new px (${total} old px declarations left)`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) process.exitCode = main(process.argv.slice(2));
