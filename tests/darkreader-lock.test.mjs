// darkreader-lock.test.mjs: every served HTML page opts out of the common dark-mode tools.
// Dark Reader: the lock meta (it repainted a demo page's filled SVG shapes white, Tony Nov 28).
// Chrome/Chromium auto-dark, Samsung Internet, Android WebView: the page's declared color-scheme (Tony 18:05).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
const ROOT = decodeURIComponent(new URL("..", import.meta.url).pathname);
const SKIP = new Set(["archive", "tests", "node_modules", ".git"]);
// calc.html is the one served page with a light mode: it keeps only darkreader-lock.
const LIGHT_PAGES = new Set(["calc.html"]);
const headOf = html => (html.match(/<head\b[^>]*>([\s\S]*?)<\/head\s*>/i) || [])[1] || "";
const hasLock = html => /<meta\s+name\s*=\s*["']darkreader-lock["']/i.test(headOf(html));
const hasDark = html => /<meta\s+name\s*=\s*["']color-scheme["']\s+content\s*=\s*["'](?:dark|only\s+dark)["']/i.test(headOf(html));
const stylesOf = head => [...head.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)].map(m => m[1]);
const rootDark = html => stylesOf(headOf(html)).some(css =>
  [...css.matchAll(/:root\b[^{}]*\{([^{}]*)\}/gi)].some(m => /color-scheme\s*:\s*dark\b/i.test(m[1])));
function pages(dir = ROOT, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory() && !SKIP.has(e.name)) pages(join(dir, e.name), out);
    else if (e.isFile() && e.name.endsWith(".html")) out.push(join(dir, e.name));
  }
  return out;
}
test("every served HTML page tells the dark-mode tools to stay off", () => {
  const list = pages();
  assert.ok(list.length >= 9, `want the served pages, found ${list.length}`);
  const missing = [];
  for (const p of list) {
    const name = relative(ROOT, p), html = readFileSync(p, "utf8");
    if (!hasLock(html)) missing.push(`${name}: missing <meta name="darkreader-lock"> in <head> (Dark Reader repaints filled SVG shapes)`);
    if (LIGHT_PAGES.has(name)) continue;
    if (!hasDark(html)) missing.push(`${name}: missing <meta name="color-scheme" content="dark"> in <head>`);
    if (!rootDark(html)) missing.push(`${name}: missing color-scheme:dark on :root in an inline <style> in <head>`);
  }
  assert.deepEqual(missing, [], "served pages must declare a dark color-scheme and lock Dark Reader out");
});
test("the matchers ignore markers outside <head> and linked stylesheets", () => {
  assert.ok(hasLock('<head><meta name="darkreader-lock"></head>'));
  assert.ok(!hasLock("<head></head><body><meta name='darkreader-lock'></body>"));
  assert.ok(!hasDark('<head><meta name="color-scheme" content="light"></head>'));
  assert.ok(hasDark('<head><meta name="color-scheme" content="only dark"></head>'));
  assert.ok(!rootDark('<head><link rel="stylesheet" href="x.css"></head>'));
  assert.ok(!rootDark('<head><style>.x{color-scheme:dark}</style></head>'));
  assert.ok(!rootDark('<head><style>:root{color-scheme:light}</style></head>'));
  assert.ok(!rootDark('<head></head><body><style>:root{color-scheme:dark}</style></body>'));
  assert.ok(rootDark('<head><style>:root{color-scheme:dark}</style></head>'));
  assert.ok(rootDark('<head><style>\n:root, html { color-scheme: dark; }\n</style></head>'));
});
