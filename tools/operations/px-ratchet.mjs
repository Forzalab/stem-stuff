#!/usr/bin/env node
/* px ratchet (Tony Dec 28 2026): no NEW px in CSS code. px does not follow the root text size, so zoomed text breaks the layout.
   Covers client/**\/*.css (not client/vendor) and the <style> blocks of index.html + client/**\/*.html. Comments are free.
   tests/px-baseline.json lists every px declaration that is still there, per file, with its count. A px declaration (or @media line) that is not
   in the list, or stands there more often than the list says, is red. No exceptions: a line = var(--bw), a corner = % or rem, 0px = 0rem.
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

export function files(root) {
  const out = [];
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const r = `${rel}/${e.name}`;
      if (e.isDirectory()) { if (e.name !== "node_modules" && r !== "client/vendor") walk(r); }
      else if (/\.(css|html)$/.test(e.name)) out.push(r);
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
    for (const { text, line } of pxOf(f.endsWith(".html") ? styleOf(src) : src)) (m[text] ||= []).push(line);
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
  for (const b of bad) console.error(`px ratchet: ${b.lines.map((l) => `${b.file}:${l}`).join(" or ")}  ${b.text.slice(0, 160)}  (${b.extra} new; ${[...new Set(b.text.match(PX))].map(rem).join(", ")})`);
  if (bad.length) { console.error("px ratchet: RED. px does not follow the text size; use rem, em or % (a line = var(--bw))"); return 1; }
  const total = Object.values(now).reduce((a, m) => a + Object.values(m).reduce((x, y) => x + y.length, 0), 0);
  console.log(`px ratchet: ok, no new px (${total} old px declarations left)`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) process.exitCode = main(process.argv.slice(2));
