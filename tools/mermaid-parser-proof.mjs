#!/usr/bin/env node
// mermaid-parser-proof.mjs — prove the six Mermaid 13.0.0 /language parser exports load
// without a renderer. Usage: node tools/mermaid-parser-proof.mjs
//
// Checks:
//  - imports each /language export in Node with no window/document
//  - parses one fixture per kind (0 error diagnostics)
//  - bundles the parse-only export for the browser (esbuild platform=browser) per parser
//    and all six together; prints raw + gzip bytes
//  - inspects the esbuild metafile: exits 1 if any renderer path is in the dependency graph
// Test-only tool: nothing is imported by the app and there is no sw.js precache entry.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import process from 'node:process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const requireFromTests = createRequire(path.join(ROOT, 'tests', 'package.json'));

const PARSERS = [
  {
    name: 'flowchart',
    parseExport: 'parseFlowchart',
    fixture: 'flowchart TD\n  A[Start] --> B{Check}\n  B -->|yes| C[Done]\n',
  },
  {
    name: 'sequence',
    parseExport: 'parseSequence',
    fixture: 'sequenceDiagram\n  participant A as Alice\n  participant B as Bob\n  A->>B: Hello\n  B-->>A: Hi\n',
  },
  {
    name: 'state',
    parseExport: 'parseState',
    fixture: 'stateDiagram-v2\n  [*] --> Idle\n  Idle --> Running: start\n  Running --> [*]\n',
  },
  {
    name: 'mindmap',
    parseExport: 'parseMindmap',
    fixture: 'mindmap\n  root((Root))\n    Branch A\n      Leaf 1\n    Branch B\n',
  },
  {
    name: 'timeline',
    parseExport: 'parseTimeline',
    fixture: 'timeline\n  title History\n  2020 : Alpha\n  2021 : Beta\n',
  },
  {
    name: 'pie',
    parseExport: 'parsePie',
    fixture: 'pie title Pets\n  "Dogs" : 3\n  "Cats" : 2\n',
  },
];

// Paths that mean renderer/drawing code entered the parser bundle.
const RENDERER_PATH_RE =
  /(^|\/)(render|renderer|renderers|svg|ascii)(\/|$)|(^|\/)mermaid\/dist\/|diagram-[^/]+\/dist\/(index|plugin|render)\b/;

function gzipBytes(buf) {
  return zlib.gzipSync(buf, { level: 9 }).length;
}

let esbuild;
try {
  esbuild = requireFromTests('esbuild');
} catch (err) {
  console.error(`FAIL esbuild not installed in tests/node_modules: ${err.message}`);
  process.exit(1);
}

if (typeof globalThis.window !== 'undefined' || typeof globalThis.document !== 'undefined') {
  console.error('FAIL expected Node without window/document');
  process.exit(1);
}
console.log('PASS node-dom-free window=undefined document=undefined');

let failed = 0;
const fail = (msg) => { failed++; console.error(`FAIL ${msg}`); };

// 1) Node imports + one fixture parse each
for (const p of PARSERS) {
  const spec = `@mermaid-js/diagram-${p.name}/language`;
  let mod;
  try {
    const resolved = requireFromTests.resolve(spec);
    mod = await import(pathToFileURL(resolved).href);
  } catch (err) {
    fail(`${p.name}: cannot import ${spec}: ${err.message}`);
    continue;
  }
  if (typeof mod.language?.parse !== 'function') {
    fail(`${p.name}: missing language.parse export in ${spec}`);
    continue;
  }
  if (typeof mod[p.parseExport] !== 'function') {
    fail(`${p.name}: missing ${p.parseExport} export in ${spec}`);
    continue;
  }
  let res;
  try {
    res = mod.language.parse(p.fixture, { keepTokens: true });
  } catch (err) {
    fail(`${p.name}: parser threw: ${err.message}`);
    continue;
  }
  const errors = (res.diagnostics || []).filter(
    (d) => d.severity === 'error' || d.severity === 'Error' || d.severity === 1,
  );
  if (errors.length) {
    fail(`${p.name}: fixture parse diagnostics: ${JSON.stringify(errors.slice(0, 3))}`);
  } else {
    console.log(`PASS ${p.name} fixture parsed diagnostics=0 tokens=${res.tokens ? 'yes' : 'no'}`);
  }
}

// 2) Browser bundles: parse-only export per parser and all six together
async function bundle(entryName, contents) {
  return esbuild.build({
    stdin: { contents, resolveDir: path.join(ROOT, 'tests'), sourcefile: entryName, loader: 'js' },
    bundle: true,
    format: 'esm',
    platform: 'browser',
    minify: true,
    write: false,
    metafile: true,
    target: ['es2022'],
    logLevel: 'silent',
  });
}

function checkInputs(label, metafile) {
  const inputs = Object.keys(metafile.inputs).sort();
  const bad = inputs.filter((x) => RENDERER_PATH_RE.test(x));
  if (bad.length) {
    fail(`${label}: renderer path in dependency graph: ${bad.slice(0, 8).join(', ')}`);
  }
  return { count: inputs.length, bad };
}

const results = [];
for (const p of PARSERS) {
  const entry = `import { ${p.parseExport} as parse } from '@mermaid-js/diagram-${p.name}/language';\nexport { parse };\n`;
  let r;
  try {
    r = await bundle(`${p.name}-entry.mjs`, entry);
  } catch (err) {
    fail(`${p.name}: bundle failed: ${err.message}`);
    continue;
  }
  const code = r.outputFiles[0].contents;
  const raw = code.length;
  const gz = gzipBytes(code);
  const { count, bad } = checkInputs(p.name, r.metafile);
  results.push({ name: p.name, raw, gz });
  console.log(`SIZE ${p.name.padEnd(9)} raw=${raw} gzip=${gz} inputs=${count} renderer=${bad.length}`);
}

const sixEntry = PARSERS.map(
  (p) => `export { ${p.parseExport} as ${p.name} } from '@mermaid-js/diagram-${p.name}/language';`,
).join('\n') + '\n';
let six = null;
try {
  const r = await bundle('six-entry.mjs', sixEntry);
  const code = r.outputFiles[0].contents;
  const { count, bad } = checkInputs('six', r.metafile);
  six = { raw: code.length, gz: gzipBytes(code), inputs: count, bad: bad.length };
  console.log(`SIZE six-together raw=${six.raw} gzip=${six.gz} inputs=${six.inputs} renderer=${six.bad}`);
} catch (err) {
  fail(`six: bundle failed: ${err.message}`);
}

// 3) Compare with Astra's recorded numbers (L439-452; 2026-12-19 measurement).
const astraFlow = 39831;
const astraSix = 83151;
const flow = results.find((x) => x.name === 'flowchart');
if (flow) {
  console.log(`COMPARE flowchart gzip=${flow.gz} astra=${astraFlow} delta=${flow.gz - astraFlow}`);
}
if (six) {
  console.log(`COMPARE six gzip=${six.gz} astra=${astraSix} delta=${six.gz - astraSix}`);
}

if (failed) {
  console.error(`FAIL mermaid-parser-proof failed=${failed}`);
  process.exit(1);
}
console.log('PASS mermaid-parser-proof six parsers parsed, no renderer path, sizes printed');
