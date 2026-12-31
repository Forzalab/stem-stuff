#!/usr/bin/env node
// same-code.mjs: JS tree proof (espree) and CSS output proof (esbuild) for codemap.py comments.
import { readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const req = createRequire(join(ROOT, "tests", "package.json"));
const [kind, oldPath, newPath] = process.argv.slice(2);
function fail(msg) { console.log("FAIL: " + String(msg).split("\n").filter(Boolean).join("\nFAIL: ")); process.exit(1); }
function pkg(name) {
  try {
    // espree is not a direct dependency; resolve it from eslint's own modules.
    if (name !== "espree") return req(name);
    const eslint = req.resolve("eslint");
    if (!eslint.startsWith(realpathSync(join(ROOT, "tests", "node_modules")) + "/")) throw new Error("outside tests");
    return createRequire(eslint)(name);
  } catch (e) { fail(name + " is not installed: cd tests && npm ci. No proof possible."); }
}
function read(path) { try { return readFileSync(path, "utf8"); } catch (e) { fail(e.message); } }
function clean(v) {
  if (Array.isArray(v)) return v.map(clean);
  if (v instanceof RegExp) return String(v);
  if (typeof v === "bigint") return v.toString() + "n";
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).filter(([k]) => !["start", "end", "loc", "range", "comments"].includes(k)).map(([k, x]) => [k, clean(x)]));
  }
  return v;
}
function parse(espree, text, sourceType) { return espree.parse(text, { ecmaVersion: "latest", sourceType }); }
function checkJs(oldT, newT) {
  const espree = pkg("espree");
  const first = t => t.split(/\r?\n/, 1)[0];
  if ((first(oldT).startsWith("#!") || first(newT).startsWith("#!")) && first(oldT) !== first(newT)) fail("hashbang differs");
  let a, b;
  try { a = parse(espree, oldT, "module"); b = parse(espree, newT, "module"); }
  catch (e) {
    if (a) fail("parse error: " + (e.message || String(e)));
    try { a = parse(espree, oldT, "script"); b = parse(espree, newT, "script"); }
    catch (e2) { fail("parse error: " + (e2.message || String(e2))); }
  }
  if (JSON.stringify(clean(a)) !== JSON.stringify(clean(b))) fail("js tree differs");
}
async function checkCss(oldT, newT) {
  const esbuild = pkg("esbuild");
  const opts = { loader: "css", minify: false, target: "esnext", legalComments: "none" };
  let a, b;
  try { a = await esbuild.transform(oldT, opts); b = await esbuild.transform(newT, opts); }
  catch (e) { fail("css parse error: " + (e.message || String(e))); }
  for (const [tag, r] of [["old", a], ["new", b]]) for (const w of r.warnings) fail("css warning (" + tag + "): " + w.text);
  if (a.code !== b.code) fail("css output differs");
}
if (kind === "js") { checkJs(read(oldPath), read(newPath)); console.log("PASS"); }
else if (kind === "css") { await checkCss(read(oldPath), read(newPath)); console.log("PASS"); }
else fail("unknown kind: " + kind);
