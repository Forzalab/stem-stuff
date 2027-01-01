// Every browser test runs on the live look (ui-v7). This is the ONE list of places that still ask for the old one (tests/old-look.json), each with its row.
// kind "twin": the step checks the old look itself, it goes with that look (TQ-3A5CFD). kind "bug": red on the live look because of a bug, its cure takes the entry out.
import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync, readdirSync } from "node:fs";
const DIR = new URL("./", import.meta.url), LIST = JSON.parse(readFileSync(new URL("old-look.json", DIR), "utf8"));
// ui: "off" (also ui: x ?? "off") | ?ui=off | ?ui=${old ? "off" : "v7"} | setItem("stem-ui", … "off") | "stem-ui": "off" | for (const ui of ["off", …]) | open(…, "off") and open("off", …) | [721, "off"]
const ASKS = /\bui: ?[^,}]*["']off["']|[?&]ui=off\b|[?&]ui=\$\{[^}]*["']off["']|["']stem-ui["'](?:: ?|, ?)[^)}]*["']off["']|\bui\b[^;]* of \[.*["']off["']|\bopen\([^;]*["']off["'] *[,)]|\[\d+, ["']off["']\]/;
const uses = src => src.split("\n").filter(l => ASKS.test(l.replace(/(^|\s)\/\/.*$/, "").replace(/\/\*.*?\*\//g, "")) && !/^\s*(await )?step\(/.test(l)).length;
test("the old look is asked for only where the list says so", t => {
  const found = {}, listed = {};
  for (const f of readdirSync(DIR)) if (f.endsWith(".mjs") && f !== "pw-browser.mjs" && f !== "old-look.test.mjs") { const n = uses(readFileSync(new URL(f, DIR), "utf8")); if (n) found[f] = n; }
  for (const e of LIST) {
    assert.match(e.row, /^TQ-[0-9A-F]{6}$/, `${e.file}: a row id`); assert.ok(["twin", "bug"].includes(e.kind) && e.step && e.uses > 0, `${e.file}: kind, step, uses`);
    listed[e.file] = (listed[e.file] || 0) + e.uses;
  }
  assert.deepEqual(found, listed, "tests/old-look.json and the test files say the same");
  const bugs = LIST.filter(e => e.kind === "bug");
  t.diagnostic(`old look: ${LIST.length} entries, ${bugs.length} wait for a bug: ${[...new Set(bugs.map(e => e.row))].join(" ") || "none"}`);
});
