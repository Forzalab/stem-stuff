// The px ratchet (tools/operations/px-ratchet.mjs): new px in CSS code or written by JS = red with file:line, px in a comment = green.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { pxOf, styleOf } from "../tools/operations/px-ratchet.mjs";

const TOOL = fileURLToPath(new URL("../tools/operations/px-ratchet.mjs", import.meta.url));
function tree(css, base, html = "") {
  const d = mkdtempSync(join(tmpdir(), "px-"));
  for (const p of ["client/vendor", "tests"]) mkdirSync(join(d, p), { recursive: true });
  writeFileSync(join(d, "client/a.css"), css); writeFileSync(join(d, "client/vendor/v.css"), "b { width: 7px }");
  writeFileSync(join(d, "index.html"), html); writeFileSync(join(d, "tests/px-baseline.json"), JSON.stringify(base));
  return d;
}
const run = (d, ...a) => { const r = spawnSync(process.execPath, [TOOL, "--root", d, ...a], { encoding: "utf8" }); return { rc: r.status, out: r.stdout + r.stderr }; };

test("a new px is red with file:line and its rem value", () => {
  const r = run(tree("/* 12px */\n.a { color: red;\n  width: 12px; }", {}));
  assert.equal(r.rc, 1); assert.match(r.out, /client\/a\.css:3 {2}width: 12px .*12px = 0\.75rem/);
});
test("px in comments, names and vendor files is free; rem, em and % are fine", () => {
  const r = run(tree("/* 12px\n 3px; */ .a-2px { width: 1rem; /* was 16px */ margin: var(--gap-4px) 5%; }", {}, "<!-- <style>a{top:1px}</style> --><p>12px</p>"));
  assert.equal(r.rc, 0, r.out);
});
test("an old px stays green; a second copy or another value is red", () => {
  const base = { "client/a.css": { "width: 12px": 1 } };
  assert.equal(run(tree(".a{width:   12px}".replace(":   ", ": "), base)).rc, 0);
  assert.equal(run(tree(".a{width: 12px} .b{width: 12px}", base)).rc, 1);
  assert.equal(run(tree(".a{width: 13px}", base)).rc, 1);
});
test("@media, custom properties, 0px, .5PX, a missing last semicolon and <style> count too", () => {
  const css = "@media (max-width: 899px) { .a { --k: 4px; top: 0px; left: -.5PX } }";
  assert.deepEqual(pxOf(css).map((d) => d.text), ["@media (max-width: 899px)", "--k: 4px", "top: 0px", "left: -.5PX"]);
  assert.deepEqual(pxOf(styleOf("<p>\n<style>\nb{top:1px}</style>")).map((d) => d.line), [3]);
});
test("a string with /* or a brace does not hide the px behind it", () => {
  assert.equal(pxOf('.a::before { content: "/* } {"; width: 3px; }').length, 1);
  assert.equal(pxOf('.a { background: url("data:x;y"); height: 3px }').length, 1);
});
test("--write shrinks the list, it never lets a new px in", () => {
  const d = tree(".a{width: 13px}", { "client/a.css": { "width: 12px": 2 } });
  assert.equal(run(d, "--write").rc, 1);
  assert.deepEqual(JSON.parse(readFileSync(join(d, "tests/px-baseline.json"), "utf8")), {});
});

const js = (code, base = {}) => { const d = tree("", base); writeFileSync(join(d, "client/b.js"), code); return run(d); };
test("JS: a new literal px is red with file:line and rem", () => {
  for (const [code, px] of [['e.style.fontSize = "20px";', "20px = 1.25rem"], ['h = `<i style="width:20px"></i>`;', "20px"], ["e.style.top = `${12}px`;", "12px = 0.75rem"],
    ['e.style.left = 20 + "px";', "20px"], ['s = "calc(21px + " + push + "px)";', "21px"], ['s = `a ${b ? "0px" : c}`;', "0px"]]) {
    const r = js("// x\n" + code);
    assert.equal(r.rc, 1, code); assert.match(r.out, /client\/b\.js:2 /); assert.ok(r.out.includes(px), r.out);
  }
});
test("JS: a measured value, a comment, a probe text and a regex are green", () => {
  const r = js(['e.style.width = `${n}px`; e.style.top = y + "px"; e.style.left = w + 12 + "px";', "// 20px", "/* 3px */ const re = /['\"]9px/;",
    'matchMedia("(max-width: 480px)"); const Q = "(min-width: 720px)"; document.fonts.load("20px KaTeX_Main"); CSS.supports(p, "blur(1px)");'].join("\n"));
  assert.equal(r.rc, 0, r.out);
});
test("JS: an old px stays green, the same one twice is red", () => {
  const base = { "client/b.js": { 'e.style.fontSize = "20px': 1 } };
  assert.equal(js('e.style.fontSize = "20px";', base).rc, 0);
  assert.equal(js('e.style.fontSize = "20px";\ne.style.fontSize = "20px";', base).rc, 1);
});
