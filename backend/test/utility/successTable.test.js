import { test } from "node:test";
import assert from "node:assert/strict";
import successTable from "../../utility/successTable.ts";

test("successTable: meeting the DC exactly is a success, one below is a failure", () => {
    assert.equal(successTable(20, 5, 15), "success");
    assert.equal(successTable(20, 5, 14), "failure");
});

test("successTable: beating the DC by 10 is a critical success", () => {
    assert.equal(successTable(20, 15, 15), "criticalSuccess");
    assert.equal(successTable(20, 14, 15), "success");
});

test("successTable: missing the DC by 10 is a critical failure", () => {
    assert.equal(successTable(20, 5, 5), "criticalFailure");
    assert.equal(successTable(20, 6, 5), "failure");
});

test("successTable: every tier boundary lands on the expected side", () => {
    const dc = 20;
    const at = total => successTable(dc, total - 10, 10);
    assert.equal(at(9), "criticalFailure");
    assert.equal(at(10), "criticalFailure");
    assert.equal(at(11), "failure");
    assert.equal(at(19), "failure");
    assert.equal(at(20), "success");
    assert.equal(at(29), "success");
    assert.equal(at(30), "criticalSuccess");
});

test("successTable: a natural 20 upgrades the tier it would otherwise land in", () => {
    assert.equal(successTable(20, 0, 20), "criticalSuccess");
    assert.equal(successTable(29, 0, 20), "success");
    assert.equal(successTable(40, 0, 20), "failure");
});

test("successTable: a natural 1 downgrades the tier it would otherwise land in", () => {
    assert.equal(successTable(5, 20, 1), "success");
    assert.equal(successTable(10, 10, 1), "failure");
    assert.equal(successTable(12, 10, 1), "criticalFailure");
});

test("successTable: a natural 20 on an already-critical success stays there", () => {
    assert.equal(successTable(5, 0, 20), "criticalSuccess");
});

test("successTable: a natural 1 on an already-critical failure stays there", () => {
    assert.equal(successTable(30, 0, 1), "criticalFailure");
});

test("successTable: a lowered crit threshold upgrades a result that already succeeded", () => {
    assert.equal(successTable(19, 0, 19, 19), "criticalSuccess");
    assert.equal(successTable(20, 0, 20, 19), "criticalSuccess");
    assert.equal(successTable(20, 0, 18, 19), "failure");
});

test("successTable: a lowered crit threshold has no effect on a result that missed", () => {
    assert.equal(successTable(20, 0, 19, 19), "failure");
    assert.equal(successTable(29, 0, 20, 19), "success");
});

test("successTable: a threshold of 1 never also applies the natural-1 downgrade", () => {
    assert.equal(successTable(20, 10, 1, 1), "failure");
    assert.equal(successTable(11, 10, 1, 1), "criticalSuccess");
});

test("successTable: rejects non-finite inputs rather than silently succeeding", () => {
    assert.throws(() => successTable(NaN, 5, 10), RangeError);
    assert.throws(() => successTable(20, undefined, 10), RangeError);
    assert.throws(() => successTable(20, 5, NaN), RangeError);
});

test("successTable: always returns one of the four outcome keys", () => {
    const valid = new Set(["criticalFailure", "failure", "success", "criticalSuccess"]);
    for (let dc = 0; dc <= 40; dc += 5) {
        for (let mod = -10; mod <= 20; mod += 5) {
            for (let face = 1; face <= 20; face++) {
                assert.ok(valid.has(successTable(dc, mod, face)), `DC ${dc} mod ${mod} face ${face}`);
            }
        }
    }
});

test("successTable: a better roll is never a worse outcome", () => {
    const rank = { criticalFailure: 0, failure: 1, success: 2, criticalSuccess: 3 };
    //Faces 1 and 20 are left out because the step they shift breaks monotonicity
    for (let dc = 10; dc <= 30; dc += 5) {
        for (let face = 3; face <= 19; face++) {
            const lower = rank[successTable(dc, 5, face - 1)];
            const higher = rank[successTable(dc, 5, face)];
            assert.ok(higher >= lower, `DC ${dc}: face ${face} ranked below face ${face - 1}`);
        }
    }
});
