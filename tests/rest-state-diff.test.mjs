// Smoke of the rest-state gate (tools/operations/rest-state-diff.mjs): compare, parts, declarations. Synthetic skeletons, no browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { compare, partsOf, parseDeclared, judge } from "../tools/operations/rest-state-diff.mjs";

const P = "body>div#tab";
const n = (path, top, height = 20) => ({ path, box: [0, top, 100, height], text: true });
const base = [n(P, 0, 200), n(`${P}>div.msg`, 0), n(`${P}>div.cl-starters`, 30), n(`${P}>div.cl-thread`, 60)];

test("same skeletons: no difference", () => assert.deepEqual(compare(base, structuredClone(base)), []));

test("re-order among siblings names the parent and both orders", () => {
  const head = [base[0], n(`${P}>div.cl-starters`, 0), n(`${P}>div.msg`, 30), base[3]];
  const d = compare(base, head);
  assert.equal(d[0], "ORDER changed in #tab: [.msg, .cl-starters, .cl-thread] -> [.cl-starters, .msg, .cl-thread]");
  assert.ok(d.includes(".cl-starters top 30 -> 0"), d.join("; "));
});

test("added and removed: only the top of the branch", () => {
  const more = [...base, n(`${P}>div.card`, 90), n(`${P}>div.card>p`, 95)];
  assert.deepEqual(compare(base, more), ["ADDED .card in #tab (top 90, height 20)"]);
  assert.deepEqual(compare(more, base), ["REMOVED .card from #tab (top 90, height 20)"]);
});

test("a move of 0.5 px is quiet, more is a difference", () => {
  const at = top => [base[0], n(`${P}>div.msg`, top), base[2], base[3]];
  assert.deepEqual(compare(base, at(0.5)), []);
  assert.deepEqual(compare(base, at(1)), [".msg top 0 -> 1"]);
});

test("parts: containers with 2+ visible children, in plain CSS names", () => {
  assert.deepEqual(partsOf([...base, n(`${P}>div.msg:2`, 90), n(`${P}>div.msg>p`, 5)]),
    [{ container: "#tab", path: P, kinds: [".msg", ".cl-starters", ".cl-thread", ".msg"] }]);
});

const body = "text\n## States this PR changes\n<!-- - q-number: in a comment -->\n- cluck-idle-starter@390: the line stands over the chip\n- `q-choice`: new key\n- no reason here\n## Other\n- q-proof: not in the section\n";
const results = () => [{ name: "cluck-idle-starter", width: 390, changed: true }, { name: "cluck-idle-starter", width: 1280, changed: true }, { name: "q-choice", width: 390, changed: false }];

test("declarations: section only, width optional, a line without a reason is reported", () => {
  const { list, bad } = parseDeclared(body);
  assert.deepEqual(list.map(d => [d.state, d.width]), [["cluck-idle-starter", 390], ["q-choice", null]]);
  assert.deepEqual(bad, ["- no reason here"]);
  assert.deepEqual(parseDeclared(undefined), { list: [], bad: [] });
});

test("none and an empty section declare zero states; the PR template example comment is not a declaration", () => {
  assert.deepEqual(parseDeclared("## States this PR changes\nnone\n\n## Checks\n- x\n"), { list: [], bad: [] });
  assert.deepEqual(parseDeclared("## States this PR changes\n\n## Checks\n"), { list: [], bad: [] });
  const tpl = fs.readFileSync(new URL("../.github/pull_request_template.md", import.meta.url), "utf8");
  assert.equal(tpl.includes("## States this PR changes") && tpl.indexOf("## States this PR changes") < tpl.indexOf("## Checks"), true, "template has the section above Checks");
  assert.deepEqual(parseDeclared(tpl), { list: [], bad: [] }, "template comment example is not a declaration");
});

test("red message tells the author to move the visual/nonvisual label; tests.yml has labeled + unlabeled", () => {
  const src = fs.readFileSync(new URL("../tools/operations/rest-state-diff.mjs", import.meta.url), "utf8");
  assert.match(src, /RED: this PR changes screens its text does not declare/);
  assert.match(src, /take the visual or nonvisual label off and put it on again: this starts a new run/);
  const wf = fs.readFileSync(new URL("../.github/workflows/tests.yml", import.meta.url), "utf8");
  assert.match(wf, /types:\s*\[[^\]]*\blabeled\b[^\]]*\bunlabeled\b/);
});

test("judge: declared, undeclared, stale", () => {
  const { undeclared, stale } = judge(results(), parseDeclared(body).list);
  assert.deepEqual(undeclared.map(r => r.width), [1280]);
  assert.deepEqual(stale.map(d => d.state), ["q-choice"]);
  assert.equal(judge(results(), []).undeclared.length, 2);
});
