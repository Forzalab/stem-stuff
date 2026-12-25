// mermaid-api.test.mjs — AC1-AC5 for the Mermaid JSON gate.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, spawnSync } from "node:child_process";
import { parseDiagram } from "../api/_mermaid/parse.mjs";
import handler from "../api/mermaid.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VENDOR_CLI = path.join(ROOT, "tools/mermaid-vendor.mjs");

function assertError(result, code, marker) {
  assert.deepEqual(Object.keys(result).sort(), ["code", "message", "ok"]);
  assert.equal(result.ok, false);
  assert.equal(result.code, code);
  assert.equal(typeof result.message, "string");
  assert.ok(result.message.length > 0 && result.message.length <= 120, "short message");
  assert.ok(!result.message.includes("\n"), "one sentence");
  if (marker) assert.ok(!result.message.includes(marker), "message must not echo source");
  return result;
}

test("AC1 vendor --check exits 0 and prints raw/gzip sizes", () => {
  const r = spawnSync(process.execPath, [VENDOR_CLI, "--check"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.match(r.stdout, /raw=\d+/);
  assert.match(r.stdout, /gzip=\d+/);
  const vendor = readFileSync(new URL("../api/_mermaid/vendor.mjs", import.meta.url), "utf8");
  assert.match(vendor, /MIT License/);
  assert.match(vendor, /MERMAID_VERSION/);
  assert.match(vendor, /13\.0\.0/);
});

test("AC2 flowchart exact JSON", () => {
  const got = parseDiagram("flowchart LR\n  A[Start] --> B{Check}\n  B -->|yes| C[Done]\n  B -.->|no| A\n  C --- A\n");
  assert.deepEqual(got, {
    ok: true,
    v: 1,
    kind: "flowchart",
    dir: "LR",
    nodes: [
      { id: "A", label: "Start", shape: "rect" },
      { id: "B", label: "Check", shape: "diamond" },
      { id: "C", label: "Done", shape: "rect" },
    ],
    edges: [
      { from: "A", to: "B", label: "", style: "solid", arrow: true },
      { from: "B", to: "C", label: "yes", style: "solid", arrow: true },
      { from: "B", to: "A", label: "no", style: "dotted", arrow: true },
      { from: "C", to: "A", label: "", style: "solid", arrow: false },
    ],
  });
});

test("AC2 state exact JSON", () => {
  const got = parseDiagram("stateDiagram-v2\n  [*] --> Idle\n  Idle --> Running: start\n  Running --> [*]\n");
  assert.deepEqual(got, {
    ok: true,
    v: 1,
    kind: "state",
    nodes: [
      { id: "root_start", label: "", type: "start" },
      { id: "Idle", label: "Idle", type: "plain" },
      { id: "Running", label: "Running", type: "plain" },
      { id: "root_end", label: "", type: "end" },
    ],
    edges: [
      { from: "root_start", to: "Idle", label: "" },
      { from: "Idle", to: "Running", label: "start" },
      { from: "Running", to: "root_end", label: "" },
    ],
  });
});

test("AC2 sequence exact JSON", () => {
  const got = parseDiagram("sequenceDiagram\n  participant A as Alice\n  participant B as Bob\n  A->>B: Hello\n  B-->>A: Hi\n");
  assert.deepEqual(got, {
    ok: true,
    v: 1,
    kind: "sequence",
    actors: [{ id: "A", label: "Alice" }, { id: "B", label: "Bob" }],
    messages: [
      { from: "A", to: "B", text: "Hello", type: "solid" },
      { from: "B", to: "A", text: "Hi", type: "dotted" },
    ],
  });
});

test("AC2 pie exact JSON", () => {
  const got = parseDiagram('pie title Pets\n  "Dogs" : 3\n  "Cats" : 2\n');
  assert.deepEqual(got, {
    ok: true,
    v: 1,
    kind: "pie",
    title: "Pets",
    slices: [{ label: "Dogs", value: 3 }, { label: "Cats", value: 2 }],
  });
});

test("AC2 timeline exact JSON", () => {
  const got = parseDiagram("timeline\n  title History\n  2020 : Alpha\n  2021 : Beta\n");
  assert.deepEqual(got, {
    ok: true,
    v: 1,
    kind: "timeline",
    title: "History",
    periods: [
      { label: "2020", events: ["Alpha"] },
      { label: "2021", events: ["Beta"] },
    ],
  });
});

test("AC2 mindmap exact JSON", () => {
  const got = parseDiagram("mindmap\n  root((Root))\n    Branch A\n      Leaf 1\n    Branch B\n");
  assert.deepEqual(got, {
    ok: true,
    v: 1,
    kind: "mindmap",
    root: {
      label: "Root",
      children: [
        { label: "Branch A", children: [{ label: "Leaf 1", children: [] }] },
        { label: "Branch B", children: [] },
      ],
    },
  });
});

const BAD = {
  empty: "",
  spaces: "   \n\t ",
  syntax: "flowchart TD\n  A[Start -->\n",
  unknown: "gantt\n  title Plan\n",
  tooLong: "flowchart TD\n" + " ".repeat(1601 - "flowchart TD\n".length),
  tooBig: "flowchart TD\n  A-->B\n  B-->C\n  C-->D\n  D-->E\n  E-->F\n  F-->G\n",
  init: '%%{init: {"theme":"dark"}}%%\nflowchart TD\n  A-->B\n',
  click: 'flowchart TD\n  A-->B\n  click A "https://example.com"\n',
  script: "flowchart TD\n  A[<script>alert(1)</script>]\n",
};

test("AC3 bad inputs return the right code, no source text, no stack", () => {
  assertError(parseDiagram(BAD.empty), "syntax");
  assertError(parseDiagram(BAD.spaces), "syntax");
  assertError(parseDiagram(BAD.syntax), "syntax", "Start");
  assertError(parseDiagram(BAD.unknown), "unknown_kind", "gantt");
  assert.equal(BAD.tooLong.length, 1601);
  assertError(parseDiagram(BAD.tooLong), "too_long", "flowchart");
  assertError(parseDiagram(BAD.tooBig), "too_big", "A-->B");
  assertError(parseDiagram(BAD.init), "unsafe", "init");
  assertError(parseDiagram(BAD.click), "unsafe", "example.com");
  assertError(parseDiagram(BAD.script), "unsafe", "<script>");
  assertError(parseDiagram('---\ntitle: x\n---\nflowchart TD\n A-->B\n'), "unsafe", "title");
  assertError(parseDiagram("flowchart TD\n A-->B; href x\n"), "unsafe", "href");
  assertError(parseDiagram("flowchart TD\n A![x](y)\n"), "unsafe", "![x]");
  assertError(parseDiagram('flowchart TD\n A@{ img: "x.png" }\n'), "unsafe", "img");
  assertError(parseDiagram("flowchart TD\n A[javascript:alert(1)]\n"), "unsafe", "javascript:");
  assertError(parseDiagram("flowchart TD\n A[data:text/html,x]\n"), "unsafe", "data:");
});

test("what the figure cannot carry is refused, never dropped", () => {
  const seq = (line) => `sequenceDiagram\n  A->>B: s\n  ${line}\n`;
  for (const src of [
    seq("loop x\n  B->>A: y\n  end"), seq("alt x\n  B->>A: y\n  end"), seq("opt x\n  B->>A: y\n  end"), seq("par x\n  B->>A: y\n  end"),
    seq("Note over A,B: n"), seq("title T"), seq("autonumber"), seq("box Grp\n  participant C\n  end"),
    ...["->", "-->", "-x", "-)", "<<->>", "->>()"].map((a) => seq(`A${a}B: t`)),
    ...["--x", "--o", "<-->", "~~~"].map((a) => `flowchart TD\n  A ${a} B\n`),
    "stateDiagram-v2\n  A --> B\n  note right of A: n\n",
    "timeline\n  section Before\n  1824 : C\n",
    'pie\n  "A" : 20\n  "A" : 30\n',
  ]) assertError(parseDiagram(src), "too_big");
  assert.equal(parseDiagram(seq("activate B\n  B-->>-A: r\n  autonumber off")).ok, true);
});

test("AC3 safety guards and drops", () => {
  assert.equal(parseDiagram("flowchart TD\n  A <--> B\n").code, "too_big");   // not "unsafe": no tag, but two heads are not carried
  assert.equal(parseDiagram("flowchart TD\n  A[Click here]\n").ok, true);
  assert.deepEqual(parseDiagram("flowchart TD\n  A[Hello<br/>World]\n"), {
    ok: true, v: 1, kind: "flowchart", dir: "TB",
    nodes: [{ id: "A", label: "Hello World", shape: "rect" }], edges: [],
  });
  const styled = parseDiagram("flowchart TD\n  A-->B\n  style A fill:#f00\n  classDef red fill:#f00\n  class A red\n  linkStyle 0 stroke:#f00\n");
  assert.equal(styled.ok, true);
  assert.equal(styled.nodes.length, 2);
  assert.deepEqual(styled.edges, [{ from: "A", to: "B", label: "", style: "solid", arrow: true }]);
  assertError(parseDiagram("flowchart TD\n  subgraph G\n    A-->B\n  end\n"), "too_big", "subgraph");
  assert.equal(parseDiagram("stateDiagram-v2\n  state Composite {\n    A-->B\n  }\n").message, "groups are not supported");
  assert.equal(parseDiagram("stateDiagram-v2\n  state Composite {\n    A-->B\n  }\n").code, "too_big");
});

test("safety exact: flowchart labels with < and > stay whole", () => {
  const got = parseDiagram('flowchart TD\n  A["v<c"] --> B["a<b, c>d"]\n  C["x < y"]\n');
  assert.equal(got.ok, true);
  assert.deepEqual(got.nodes.map((n) => [n.id, n.label]), [["A", "v<c"], ["B", "a<b, c>d"], ["C", "x < y"]]);
});

test("safety exact: sequence Data/File/Image actors and message prefixes stay whole", () => {
  const got = parseDiagram("sequenceDiagram\n  participant Data\n  participant File\n  participant Client as Image\n  Client->>Data: read image: file 3\n  Data->>Client: image: real\n  Client->>File: file: 3\n  File->>Data: data: 5\n");
  assert.equal(got.ok, true);
  assert.deepEqual(got.actors.map((a) => a.label), ["Data", "File", "Image"]);
  assert.deepEqual(got.messages.map((m) => m.text), ["read image: file 3", "image: real", "file: 3", "data: 5"]);
});

test("safety exact: state description with Image: stays whole", () => {
  const got = parseDiagram("stateDiagram-v2\n  [*] --> Idle\n  Idle: Image: real and inverted\n");
  assert.equal(got.ok, true);
  assert.equal(got.nodes.find((n) => n.id === "Idle").label, "Image: real and inverted");
});

test("safety exact: mindmap node lines starting class/style/click/href are kept", () => {
  const got = parseDiagram("mindmap\n  root((Root))\n    class schedule\n    style guide\n    click rate\n    href\n");
  assert.equal(got.ok, true);
  assert.deepEqual(got.root.children.map((c) => c.label), ["class schedule", "style guide", "click rate", "href"]);
});

test("safety exact: timeline period starting with style is kept", () => {
  const got = parseDiagram("timeline\n  title Styles\n  style : baroque\n");
  assert.equal(got.ok, true);
  assert.deepEqual(got.periods, [{ label: "style", events: ["baroque"] }]);
});

test("safety exact: tags, schemes, images, directives still reject", () => {
  const unsafe = [
    "flowchart TD\n  A[<script>alert(1)</script>]\n",
    "flowchart TD\n  A[<img src=x onerror=alert(1)>]\n",
    "flowchart TD\n  A[</b>]\n",
    "flowchart TD\n  A[<!-- x -->]\n",
    "flowchart TD\n  A[https://a.b]\n",
    "flowchart TD\n  A[www.a.b]\n",
    "flowchart TD\n  A[javascript:alert(1)]\n",
    "flowchart TD\n  A[data:text/html;base64,xx]\n",
    "flowchart TD\n  A[data:image/png;base64,xx]\n",
    "flowchart TD\n  A[mailto:a@b.c]\n",
    "flowchart TD\n  A![x](y)\n",
    'flowchart TD\n  A@{ img: "x" }\n',
    "%%{init: {}}%%\nflowchart TD\n  A-->B\n",
    "---\ntitle: x\n---\nflowchart TD\n  A-->B\n",
    "flowchart TD\n  A-->B\n  click A call f()\n",
    "flowchart TD\n  A --> B; click A href x\n",
    "stateDiagram-v2\n  [*] --> Idle\n  click Idle call f()\n",
  ];
  for (const src of unsafe) assertError(parseDiagram(src), "unsafe");
});

test("#quot; reads as a quote mark in every kind of label", () => {
  const c = "say #quot;q#quot;", want = 'say "q"';
  const cases = {
    flowchart: [`flowchart TD\n A["${c}"] -->|"${c}"| B["R&D quot; &amp;"]`, (d) => [d.nodes[0].label, d.edges[0].label]],
    state: [`stateDiagram-v2\n state "${c}" as S\n S --> T: ${c}`, (d) => [d.nodes[0].label, d.edges[0].label]],
    sequence: [`sequenceDiagram\n participant A as ${c}\n A->>A: ${c}`, (d) => [d.actors[0].label, d.messages[0].text]],
    mindmap: [`mindmap\n  root(("${c}"))\n    ["${c}"]`, (d) => [d.root.label, d.root.children[0].label]],
    timeline: [`timeline\n title ${c}\n ${c} : ${c}`, (d) => [d.title, d.periods[0].label, d.periods[0].events[0]]],
    pie: [`pie title ${c}\n "${c}" : 2`, (d) => [d.title, d.slices[0].label]],
  };
  const got = {};
  for (const [kind, [src, read]] of Object.entries(cases)) got[kind] = read(parseDiagram(src));
  assert.deepEqual(got, Object.fromEntries(Object.entries(got).map(([k, v]) => [k, v.map(() => want)])));
  assert.equal(parseDiagram('flowchart TD\n B["R&D quot; &amp;"]').nodes[0].label, "R&D quot; &amp;");
});

test("labels trim, cap at 80, empty titles are empty strings", () => {
  const long = "x".repeat(81);
  const got = parseDiagram(`flowchart TD\n  A[${long}]\n`);
  assert.equal(got.nodes[0].label, "x".repeat(79) + "…");
  assert.equal(got.nodes[0].label.length, 80);
  assert.equal(parseDiagram("pie\n  \"A\" : 1\n").title, "");
  assert.equal(parseDiagram("timeline\n  2020 : A\n").title, "");
});

test("labels cut whole characters, unicode stays valid UTF-8", () => {
  const lone = (s) => Array.from(s).some((c) => c.codePointAt(0) >= 0xd800 && c.codePointAt(0) <= 0xdfff);
  const cases = [["emoji", "😀".repeat(41), "😀".repeat(41)], ["family", "👨‍👩‍👧‍👦".repeat(10), "👨‍👩‍👧‍👦".repeat(10)],
    ["flag", "🇺🇸".repeat(10), "🇺🇸".repeat(10)], ["combining", "e\u0301".repeat(41), null], ["rtl", "مرحبا بالعالم שלום", "مرحبا بالعالم שלום"]];
  for (const [name, label, exact] of cases) {
    const got = parseDiagram(`flowchart TD\n  A["${label}"]\n`);
    assert.equal(got.ok, true, name);
    const out = got.nodes[0].label;
    assert.equal(lone(out), false, `${name}: lone surrogate`);
    assert.equal(Buffer.from(out, "utf8").toString("utf8"), out, `${name}: utf8`);
    if (exact !== null) assert.equal(out, exact, name);
  }
});

test("limits and edges at the boundary", () => {
  const six = "flowchart TD\n  A-->B\n  B-->C\n  C-->D\n  D-->E\n  E-->F\n";
  assert.equal(parseDiagram(six).nodes.length, 6);
  assertError(parseDiagram(six + "  F-->G\n"), "too_big");

  const stateN = (n) => "stateDiagram-v2\n  [*] --> S0\n" + Array.from({ length: n - 1 }, (_, i) => `  S${i} --> S${i + 1}`).join("\n") + `\n  S${n - 1} --> [*]\n`;
  assert.equal(parseDiagram(stateN(6)).nodes.length, 8);
  assertError(parseDiagram(stateN(7)), "too_big");

  const seq = (actors, msgs) => "sequenceDiagram\n" + Array.from({ length: actors }, (_, i) => `  participant P${i}`).join("\n") + "\n" + Array.from({ length: msgs }, (_, i) => `  P0->>P${i % actors}: m${i}`).join("\n") + "\n";
  assert.equal(parseDiagram(seq(3, 6)).messages.length, 6);
  assertError(parseDiagram(seq(4, 1)), "too_big");
  assertError(parseDiagram(seq(3, 7)), "too_big");

  const mind = (n) => "mindmap\n  root((R))\n" + Array.from({ length: n - 1 }, (_, i) => `    N${i}`).join("\n") + "\n";
  assert.equal(parseDiagram(mind(7)).ok, true);
  assertError(parseDiagram(mind(8)), "too_big");

  const line = (n) => "timeline\n" + Array.from({ length: n }, (_, i) => `  ${2000 + i} : E${i}`).join("\n") + "\n";
  assert.equal(parseDiagram(line(6)).periods.length, 6);
  assertError(parseDiagram(line(7)), "too_big");

  const pie = (n) => "pie\n" + Array.from({ length: n }, (_, i) => `  "S${i}" : ${i + 1}`).join("\n") + "\n";
  assert.equal(parseDiagram(pie(5)).slices.length, 5);
  assertError(parseDiagram(pie(6)), "too_big");
});

let server, base, oldFlag;
before(async () => {
  oldFlag = process.env.FIG_DIAGRAM;
  server = http.createServer((req, res) => handler(req, res));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}/api/mermaid`;
});
after(async () => {
  if (oldFlag === undefined) delete process.env.FIG_DIAGRAM; else process.env.FIG_DIAGRAM = oldFlag;
  await new Promise((resolve) => server.close(resolve));
});

async function httpCall(method, body, flag) {
  if (flag === undefined) delete process.env.FIG_DIAGRAM; else process.env.FIG_DIAGRAM = flag;
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.body = typeof body === "string" ? body : JSON.stringify(body);
    opts.headers["content-type"] = "application/json";
  }
  const r = await fetch(base, opts);
  const text = await r.text();
  let json;
  try { json = JSON.parse(text); } catch { assert.fail(`non-JSON response: ${text}`); }
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.match(r.headers.get("content-type") || "", /application\/json/);
  return { status: r.status, json };
}

test("AC4 real local HTTP handler status matrix", async () => {
  let r = await httpCall("GET", undefined, "0");
  assert.deepEqual([r.status, r.json.code], [503, "disabled"]);
  r = await httpCall("POST", { source: "flowchart TD\n A-->B\n" }, undefined);
  assert.deepEqual([r.status, r.json.code], [503, "disabled"]);
  r = await httpCall("GET", undefined, "1");
  assert.deepEqual([r.status, r.json.code], [405, "method_not_allowed"]);
  r = await httpCall("POST", '{"source":', "1");
  assert.deepEqual([r.status, r.json.code], [400, "bad_request"]);
  r = await httpCall("POST", { source: 123 }, "1");
  assert.deepEqual([r.status, r.json.code], [400, "bad_request"]);
  r = await httpCall("POST", { source: "x".repeat(9000) }, "1");
  assert.deepEqual([r.status, r.json.code], [413, "too_large"]);
  r = await httpCall("POST", { source: "flowchart TD\n A-->B\n" }, "1");
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
  assert.equal(r.json.kind, "flowchart");
  r = await httpCall("POST", { source: BAD.empty }, "1");
  assert.deepEqual([r.status, r.json.code], [422, "syntax"]);
  r = await httpCall("POST", { source: BAD.click }, "1");
  assert.deepEqual([r.status, r.json.code], [422, "unsafe"]);
  assert.deepEqual(Object.keys(r.json).sort(), ["code", "message", "ok"]);
});

test("POST /api/mermaid requires application/json Content-Type", async () => {
  const old = process.env.FIG_DIAGRAM;
  process.env.FIG_DIAGRAM = "1";
  try {
    const body = JSON.stringify({ source: "flowchart TD\n  A-->B\n" });
    const check = async (headers, status) => {
      const r = await fetch(base, { method: "POST", headers, body }); const json = await r.json();
      assert.equal(r.status, status, JSON.stringify(headers));
      if (status === 415) assert.equal(json.ok, false);
    };
    for (const [ct, status] of [[null, 415], ["text/plain", 415], ["application/json-patch+json", 415],
      ["application/json; charset=utf-8", 200], ["APPLICATION/JSON; Charset=UTF-8", 200]]) {
      await check(ct === null ? {} : { "content-type": ct }, status);
    }
  } finally { if (old === undefined) delete process.env.FIG_DIAGRAM; else process.env.FIG_DIAGRAM = old; }
});

test("FIG_DIAGRAM accepts diagram_on's flag words (1/on/true/yes any case)", async () => {
  for (const f of ["1", "on", "ON", "true", "True", "yes", " YES "]) assert.equal((await httpCall("POST", { source: "flowchart TD\n A-->B\n" }, f)).status, 200, f);
  for (const f of ["", "0", "off", "false", "no", "2"]) assert.equal((await httpCall("POST", { source: "flowchart TD\n A-->B\n" }, f)).status, 503, f);
});

test("safety exact: honest diagrams return HTTP 200", async () => {
  const sources = [
    'flowchart TD\n  A["v<c"] --> B["a<b, c>d"]\n  C["x < y"]\n',
    "sequenceDiagram\n  participant Data\n  participant File\n  participant Client as Image\n  Client->>Data: read image: file 3\n",
    "stateDiagram-v2\n  [*] --> Idle\n  Idle: Image: real and inverted\n",
    "mindmap\n  root((Root))\n    class schedule\n    style guide\n    click rate\n    href\n",
    "timeline\n  title Styles\n  style : baroque\n",
  ];
  for (const source of sources) {
    const r = await httpCall("POST", { source }, "1");
    assert.equal(r.status, 200);
  }
});

function median(xs) {
  const a = [...xs].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

const CHILD_SERVER = `
const http = require('node:http');
const handler = require(process.env.MERMAID_HANDLER);
const cpuMs = [];
const s = http.createServer((req, res) => {
  if (req.url === '/__stats') {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ rss: process.memoryUsage().rss, cpuMs }));
    return;
  }
  const c0 = process.cpuUsage();
  res.on('finish', () => {
    const c = process.cpuUsage(c0);
    cpuMs.push((c.user + c.system) / 1000);
  });
  Promise.resolve(handler(req, res)).catch(() => {
    if (!res.headersSent) { res.statusCode = 500; res.setHeader('content-type', 'application/json'); }
    res.end(JSON.stringify({ ok: false, code: 'internal', message: 'The diagram parser failed.' }));
  });
});
s.listen(0, '127.0.0.1', () => console.log(JSON.stringify({ port: s.address().port })));
`;

test("AC5 cold first call, slowest bad input, median, RSS and CPU time", async () => {
  const child = spawn(process.execPath, ["-e", CHILD_SERVER], {
    cwd: ROOT,
    env: { ...process.env, FIG_DIAGRAM: "1", MERMAID_HANDLER: path.join(ROOT, "api/mermaid.js") },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (d) => { stderr += d; });
  try {
    const port = await new Promise((resolve, reject) => {
      let buf = "";
      child.stdout.on("data", (d) => {
        buf += d;
        const nl = buf.indexOf("\n");
        if (nl >= 0) { try { resolve(JSON.parse(buf.slice(0, nl)).port); } catch (e) { reject(e); } }
      });
      child.on("exit", (code) => reject(new Error(`child exited ${code}: ${stderr}`)));
    });
    const url = `http://127.0.0.1:${port}/api/mermaid`;
    async function post(source) {
      const t0 = performance.now();
      const r = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ source }),
      });
      const json = await r.json();
      return { ms: performance.now() - t0, status: r.status, json };
    }
    const bad = [
      ["tooBig", BAD.tooBig], ["syntax", BAD.syntax], ["unknown", BAD.unknown],
      ["tooLong", BAD.tooLong], ["init", BAD.init], ["click", BAD.click],
      ["script", BAD.script], ["empty", BAD.empty],
    ];
    const first = await post(bad[0][1]);
    assert.equal(first.status, 422);
    const badTimes = [{ name: bad[0][0], ms: first.ms }];
    for (const [name, src] of bad.slice(1)) {
      const r = await post(src);
      assert.equal(r.status, 422, name);
      badTimes.push({ name, ms: r.ms });
    }
    const slowest = badTimes.reduce((a, b) => (b.ms > a.ms ? b : a));
    const slowestSrc = bad.find(([name]) => name === slowest.name)[1];
    const fiftyBad = [];
    for (let i = 0; i < 50; i += 1) fiftyBad.push((await post(slowestSrc)).ms);

    const goodSrc = "flowchart LR\n A[Start] --> B[Done]\n";
    const twoHundred = [];
    for (let i = 0; i < 200; i += 1) {
      const r = await post(goodSrc);
      assert.equal(r.status, 200);
      twoHundred.push(r.ms);
    }
    const stats = await (await fetch(`http://127.0.0.1:${port}/__stats`)).json();
    const normalCpu = stats.cpuMs.slice(-200);
    const cpuPerCall = normalCpu.reduce((a, b) => a + b, 0) / normalCpu.length;
    const firstMs = first.ms;
    const slowestMs = slowest.ms;
    const median50 = median(fiftyBad);
    const medianNormal50 = median(twoHundred.slice(0, 50));
    const rssMb = stats.rss / (1024 * 1024);
    assert.ok(firstMs < 2000, `first call ${firstMs} ms`);
    assert.ok(slowestMs < 2000, `slowest bad ${slowestMs} ms`);
    console.log(`AC5 first call ms=${firstMs.toFixed(1)}`);
    console.log(`AC5 slowest bad input ms=${slowestMs.toFixed(1)} (${slowest.name})`);
    console.log(`AC5 median of 50 calls ms=${median50.toFixed(1)}`);
    console.log(`AC5 median of 50 normal calls ms=${medianNormal50.toFixed(1)}`);
    console.log(`AC5 RSS after 200 calls MB=${rssMb.toFixed(1)}`);
    console.log(`AC5 CPU ms per normal call=${cpuPerCall.toFixed(3)}`);
  } finally {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise((resolve) => child.once("exit", resolve));
    }
  }
});
