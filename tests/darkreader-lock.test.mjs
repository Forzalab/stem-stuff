// darkreader-lock.test.mjs: every served HTML page opts out of Dark Reader (Tony, Nov 28: it repainted a demo page's filled SVG shapes white). Walk the repo, so any new lab/demo page is guarded too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
const ROOT = decodeURIComponent(new URL("..", import.meta.url).pathname);
const SKIP = new Set(["archive", "tests", "node_modules", ".git"]);
const headOf = html => (html.match(/<head\b[^>]*>([\s\S]*?)<\/head\s*>/i) || [])[1] || "";
const hasLock = html => /<meta\s+name\s*=\s*["']darkreader-lock["']/i.test(headOf(html));
const hasDark = html => /<meta\s+name\s*=\s*["']color-scheme["']\s+content\s*=\s*["']dark["']/i.test(headOf(html));
function pages(dir = ROOT, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory() && !SKIP.has(e.name)) pages(join(dir, e.name), out);
    else if (e.isFile() && e.name.endsWith(".html")) out.push(join(dir, e.name));
  }
  return out;
}
test("every served HTML page tells Dark Reader to stay off", () => {
  const list = pages();
  assert.ok(list.length >= 9, `want the served pages, found ${list.length}`);
  for (const p of list) {
    const name = relative(ROOT, p), html = readFileSync(p, "utf8");
    assert.ok(hasLock(html), `${name}: missing <meta name="darkreader-lock"> in <head> (Dark Reader repaints filled SVG shapes)`);
    assert.ok(hasDark(html), `${name}: missing <meta name="color-scheme" content="dark"> in <head>`);
  }
});
test("the matcher ignores a lock outside <head> and a light scheme", () =>
  assert.ok(hasLock('<head><meta name="darkreader-lock"></head>') &&
    !hasLock("<head></head><body><meta name='darkreader-lock'></body>") &&
    !hasDark('<head><meta name="color-scheme" content="light"></head>')));
