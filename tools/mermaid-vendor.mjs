#!/usr/bin/env node
// mermaid-vendor.mjs — build/check api/_mermaid/vendor.mjs from the six Mermaid 13 parse exports.
// Usage: node tools/mermaid-vendor.mjs [--check]
// Exit 1 on a renderer path in the graph, a failed build, or (with --check) a stale/missing file.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import process from 'node:process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const requireFromTests = createRequire(path.join(ROOT, 'tests', 'package.json'));
const OUT = path.join(ROOT, 'api', '_mermaid', 'vendor.mjs');
const CHECK = process.argv.includes('--check');

const PARSERS = [
  { name: 'flowchart', parseExport: 'parseFlowchart' },
  { name: 'sequence', parseExport: 'parseSequence' },
  { name: 'state', parseExport: 'parseState' },
  { name: 'mindmap', parseExport: 'parseMindmap' },
  { name: 'timeline', parseExport: 'parseTimeline' },
  { name: 'pie', parseExport: 'parsePie' },
];
const RENDERER_PATH_RE =
  /(^|\/)(render|renderer|renderers|svg|ascii)(\/|$)|(^|\/)mermaid\/dist\/|diagram-[^/]+\/dist\/(index|plugin|render)\b/;

let esbuild;
try {
  esbuild = requireFromTests('esbuild');
} catch (err) {
  console.error(`FAIL esbuild not installed in tests/node_modules: ${err.message}`);
  process.exit(1);
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'package.json'), 'utf8'));
const version = pkg.devDependencies && pkg.devDependencies.mermaid;
if (!version) {
  console.error('FAIL mermaid version missing from tests/package.json');
  process.exit(1);
}

const entry = [
  `export const MERMAID_VERSION = ${JSON.stringify(version)};`,
  ...PARSERS.map((p) => `export { ${p.parseExport} as ${p.name} } from '@mermaid-js/diagram-${p.name}/language';`),
  '',
].join('\n');

let built;
try {
  built = await esbuild.build({
    stdin: { contents: entry, resolveDir: path.join(ROOT, 'tests'), sourcefile: 'vendor-entry.mjs', loader: 'js' },
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: ['es2022'],
    minify: true,
    legalComments: 'none',
    banner: { js: `/*! Mermaid ${version} - MIT License - https://github.com/mermaid-js/mermaid/blob/develop/LICENSE */` },
    write: false,
    metafile: true,
    logLevel: 'silent',
  });
} catch (err) {
  console.error(`FAIL mermaid vendor build failed: ${err.message}`);
  process.exit(1);
}

const inputs = Object.keys(built.metafile.inputs).sort();
const bad = inputs.filter((x) => RENDERER_PATH_RE.test(x));
if (bad.length) {
  console.error(`FAIL renderer path in dependency graph: ${bad.slice(0, 8).join(', ')}`);
  process.exit(1);
}

const code = Buffer.from(built.outputFiles[0].contents);
const raw = code.length;
const gzip = zlib.gzipSync(code, { level: 9 }).length;
console.log(`SIZE api/_mermaid/vendor.mjs raw=${raw} gzip=${gzip} inputs=${inputs.length} renderer=0`);

if (CHECK) {
  let current;
  try {
    current = fs.readFileSync(OUT);
  } catch {
    console.error('FAIL api/_mermaid/vendor.mjs is missing; run node tools/mermaid-vendor.mjs');
    process.exit(1);
  }
  if (Buffer.compare(current, code) !== 0) {
    console.error('FAIL api/_mermaid/vendor.mjs differs from a fresh build; run node tools/mermaid-vendor.mjs');
    process.exit(1);
  }
  console.log('PASS mermaid-vendor --check');
} else {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, code);
  console.log(`WROTE api/_mermaid/vendor.mjs raw=${raw} gzip=${gzip}`);
}
