// preview-shots.mjs pure part: the sha prefix compare (smoke).
import assert from "node:assert/strict";
import { shaOk } from "../tools/operations/preview-shots.mjs";
assert.equal(shaOk("abc1234", "abc1234def5678901234567890123456789012ab"), true);
assert.equal(shaOk("abc1234", "abd1234def"), false);
assert.equal(shaOk("", "abc1234"), false);
assert.equal(shaOk("abc", "abc1234"), false, "too short to prove anything");
console.log("ok preview-shots parse");
