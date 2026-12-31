import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PATHS } from "./paths.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RUN = path.join(ROOT, "tests/run-all.sh");

function affected(...files) {
  return execFileSync("bash", [RUN, "--affected", ...files], { cwd: ROOT, encoding: "utf8" });
}

function walkClient(dir, out = []) {
  for (const ent of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${ent.name}`;
    if (ent.isDirectory()) walkClient(rel, out);
    else out.push(rel);
  }
  return out;
}

// a real fetch( call, not a comment-only mention: comments blanked the house way (tests/style.test.mjs)
const hasRealFetch = (rel) =>
  /\bfetch\s*\(/.test(readFileSync(path.join(ROOT, rel), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, " "));

test("paths.mjs and paths.py export the same layout", () => {
  const py = [
    "import json, sys",
    `sys.path.insert(0, ${JSON.stringify(path.join(ROOT, "tests"))})`,
    "import paths",
    "print(json.dumps(paths.PATHS, sort_keys=True))",
  ].join("\n");
  const mirror = JSON.parse(execFileSync("python3", ["-c", py], { encoding: "utf8" }));
  assert.deepEqual(mirror, JSON.parse(JSON.stringify(PATHS)));
});

test("a known file maps to known units", () => {
  const out = affected("client/answer/drill_core/app.css");
  assert.match(out, /^ux-flows@phone$/m);
  assert.match(out, /^telemetry$/m);
  assert.match(out, /^desk-layout@1$/m);
});

test("serve.py reaches both pipes", () => {
  const out = affected("server/http_server/serve.py");
  assert.match(out, /^unittest$/m);
  assert.match(out, /^npm$/m);
  assert.match(out, /^ux-flows@phone$/m);
});

test("an unknown layout path falls back to every layout unit", () => {
  const out = affected("no-such-file.css");
  assert.match(out, /^unmapped: no-such-file\.css -> all layout /m);
  assert.match(out, /^ux-flows@phone$/m);
  assert.match(out, /^stages@desk$/m);
});

test("an unknown logic path falls back to the logic runners", () => {
  const out = affected("no-such-file.py");
  assert.match(out, /^unmapped: no-such-file\.py -> all logic /m);
  assert.match(out, /^unittest$/m);
  assert.match(out, /^npm$/m);
  assert.doesNotMatch(out, /^ux-flows@phone$/m);
});

test("a root module imported by serve.py inherits serve.py's units", () => {
  const serve = new Set(affected("server/http_server/serve.py").trim().split("\n"));
  const expr = new Set(affected("server/answer_grading/expr.py").trim().split("\n"));
  assert.ok(serve.size > 10, "serve.py should reach many units");
  for (const u of serve) assert.ok(expr.has(u), `expr.py is missing ${u}`);
});

test("a .js file under tests/ is layout, not logic", () => {
  // join() so this test file does not itself name the fixture in gen-auto's edge (a)
  const out = affected(["tests", "e2e", "fixture", "app.js"].join("/"));
  assert.match(out, /^unmapped: tests\/e2e\/fixture\/app\.js -> all layout /m);
  assert.match(out, /^ux-flows@phone$/m);
  assert.match(out, /^stages@desk$/m);
  assert.doesNotMatch(out, /^unittest$/m);
  assert.doesNotMatch(out, /^npm$/m);
});

test("--report lists a file mapped to ALL logic", () => {
  const out = execFileSync("bash", [RUN, "--affected", "--report", "aiw.py", "no-such-file.py"], {
    cwd: ROOT, encoding: "utf8",
  });
  assert.match(out, /^all \(2\): aiw\.py no-such-file\.py$/m);
});

test("--report prints a median and the ALL files", () => {
  const out = execFileSync("bash", [RUN, "--affected", "--report", "client/answer/drill_core/app.css", "index.html"], {
    cwd: ROOT, encoding: "utf8",
  });
  assert.match(out, /^report: 2 files, median [0-9.]+ units\/file$/m);
  assert.match(out, /^all \(\d+\): .*index\.html/m);
});

test("pinned-look CSS maps to the smokes that read it, by name (the part is looked up)", () => {
  // hand.tsv names the smoke (verdict-draw.smoke.mjs), run-all.sh --affected asks smokes.pw.mjs --part for its part: parts are dealt by
  // sorted position, so a written smokes@N goes stale with every new smoke (#932: three rows were). smokes@1 stays as the old pin (E-CI-14).
  // Stems, not literal file names: a literal name here would let gen-auto edge (a) add the file to the map under test.
  const pinned = [
    ["client", "answer", "answer_strip", "strip"].join("/") + ".css",
    ["client", "answer", "answer_strip", "verdict-v7"].join("/") + ".css",
    ["client", "answer", "keyf_glass", "keyf-glass"].join("/") + ".css",
  ];
  for (const f of pinned) {
    const out = affected(f);
    assert.match(out, /^smokes@1$/m, `${f} must select smokes@1`);
    assert.doesNotMatch(out, /^unmapped:/m, `${f} must be mapped in hand.tsv`);
  }
  const rows = readFileSync(path.join(ROOT, "tests/handmaps/hand.tsv"), "utf8");
  assert.doesNotMatch(rows, /smokes@[2-9]/, "hand.tsv: name the smoke (x.smoke.mjs), not its part");
  const part = (smoke) => execFileSync("node", ["tests/smokes.pw.mjs", "--part", smoke], { cwd: ROOT, encoding: "utf8" }).trim();
  const reads = [["inputbox-static", "verdict-draw", "verdict-morph"], ["inputbox-static", "verdict-draw", "verdict-morph"], ["ask-glass", "keyf-glass"]];
  pinned.forEach((f, i) => {
    const out = affected(f);
    for (const s of reads[i]) assert.match(out, new RegExp(`^smokes@${part(s + ".smoke.mjs")}$`, "m"), `${f} must select the part that runs ${s}.smoke.mjs`);
  });
  // must-not-catch: an unrelated mapped CSS must not pull the inputbox smoke in.
  const unrelated = ["client", "answer", "navigation", "nav"].join("/") + ".css";
  assert.doesNotMatch(affected(unrelated), /^smokes@1$/m, `${unrelated} must not select smokes@1`);
});

test("every client file with a real fetch( selects incident", () => {
  const fetchFiles = walkClient("client").filter(
    (f) => /\.(?:js|mjs|html)$/.test(f) && !f.startsWith("client/vendor/") && hasRealFetch(f),
  );
  assert.ok(fetchFiles.length > 0, "probe should find client files calling fetch(");
  const missing = fetchFiles.filter((f) => !/^incident$/m.test(affected(f)));
  assert.deepEqual(missing, [], `client fetch( files missing incident: ${missing.join(" ")}`);
  // must-not-catch, real near misses: the offline wrapper talks about fetch in comments but never calls it;
  // the vendored font bundle really calls fetch(, yet vendor files are not ours to flag.
  // stems split at the dot so gen-auto edge (a) does not add these names to the map under test.
  const offline = ["client", "shell", `offline${".js"}`].join("/");
  assert.ok(!fetchFiles.includes(offline), `${offline} is comment-only about fetch and must not be flagged`);
  const vendor = ["client", "vendor", "katex", `katex.min${".js"}`].join("/");
  assert.ok(readFileSync(path.join(ROOT, vendor), "utf8").includes("fetch("), "vendor near miss should really call fetch(");
  assert.ok(!fetchFiles.includes(vendor), `${vendor} is vendor code and must not be flagged`);
});

test("a changed smoke selects the smokes part that runs it, plus the logic units (#929: its own change ran no browser block)", () => {
  // stems, not literal file names (see the pinned-look test above). ask-glass is in smokes.pw.mjs PIN, the other is dealt round-robin.
  // cluck-pin-keep is pinned and takes no turn (smokes.pw.mjs NO_TURN).
  const smokes = readdirSync(path.join(ROOT, "tests")).filter(f => f.endsWith(".smoke.mjs") && !f.startsWith("cluck-pin-keep.")).sort();
  for (const stem of ["desktop-no-page-scroll", "ask-glass"]) {
    const f = stem + ".smoke.mjs", i = smokes.indexOf(f);
    assert.ok(i >= 0, f + " exists");
    const part = stem === "ask-glass" ? 3 : (i % 4) + 1;
    const units = affected("tests/" + f).trim().split("\n");
    for (const u of ["smokes@" + part, "unittest", "npm"]) assert.ok(units.includes(u), `${f} -> ${u}: ${units}`);
    assert.ok(!units.some(u => u.startsWith("unmapped")), "a smoke is mapped");
  }
  assert.match(affected("tests/gone.smoke" + ".mjs"), /^unmapped: /m);
});

test("smokes.pw.mjs --parts prints the --part answer for every smoke", () => {
  const smokes = readdirSync(path.join(ROOT, "tests")).filter((f) => f.endsWith(".smoke.mjs")).sort();
  const out = execFileSync("node", ["tests/smokes.pw.mjs", "--parts"], { cwd: ROOT, encoding: "utf8", env: { ...process.env, SMOKES_SHARD: "1/0" } });
  const got = new Map(out.trim().split("\n").filter(Boolean).map((l) => l.trim().split(/\s+/)));
  assert.deepEqual([...got.keys()].sort(), smokes);
  for (const f of smokes) assert.equal(got.get(f), execFileSync("node", ["tests/smokes.pw.mjs", "--part", f], { cwd: ROOT, encoding: "utf8" }).trim(), f);
});
test("toast.js gets every smoke part that names it, looked up at run time", () => {
  const toast = ["client", "shell", "toast", "toast"].join("/") + ".js", units = affected(toast).trim().split("\n");
  for (const stem of ["toast-coachbold", "reward-row-toast"]) {
    const part = execFileSync("node", ["tests/smokes.pw.mjs", "--part", stem + ".smoke.mjs"], { cwd: ROOT, encoding: "utf8" }).trim();
    assert.ok(units.includes("smokes@" + part), `${toast} -> smokes@${part}`);
  }
});
test("smoke edges never create rows: first-row fallbacks stay unmapped", () => {
  const cluckbtn = ["client", "cluck", "cluck_btn", "cluckbtn"].join("/") + ".js", out = affected(cluckbtn);
  assert.match(out, /^unmapped: /m); assert.match(out, /^cluck-btn$/m);
  const ink = ["tests", "lib", "mc-ink"].join("/") + ".mjs", inkOut = affected(ink);
  assert.match(inkOut, /^unmapped: /m); assert.match(inkOut, /^unittest$/m); assert.match(inkOut, /^npm$/m);
});
