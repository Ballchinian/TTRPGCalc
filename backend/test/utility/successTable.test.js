import { test } from "node:test";
import assert from "node:assert/strict";
import successTable from "../../utility/successTable.js";

/*
    The degree-of-success table every roll in the app passes through. Cases are written as
    (DC, modifier, die face) so the arithmetic is visible: total = face + modifier, and the
    tier boundaries sit at DC-10, DC, DC+10.
*/

//Plain tiers, no natural 1 or 20 involved

test("successTable: meeting the DC exactly is a success, one below is a failure", () => {
    //DC 20, +5 modifier: face 15 totals 20, face 14 totals 19
    assert.equal(successTable(20, 5, 15), "success");
    assert.equal(successTable(20, 5, 14), "failure");
});

test("successTable: beating the DC by 10 is a critical success", () => {
    //face 15 + 15 modifier = 30, exactly DC+10
    assert.equal(successTable(20, 15, 15), "criticalSuccess");
    //one short of the margin stays a plain success
    assert.equal(successTable(20, 14, 15), "success");
});

test("successTable: missing the DC by 10 is a critical failure", () => {
    //face 5 + 5 modifier = 10, exactly DC-10
    assert.equal(successTable(20, 5, 5), "criticalFailure");
    //one inside the margin stays a plain failure
    assert.equal(successTable(20, 6, 5), "failure");
});

test("successTable: every tier boundary lands on the expected side", () => {
    const dc = 20;
    //Face is held at 10 and the modifier carries the total, so no case trips the natural 1/20 rules
    const at = total => successTable(dc, total - 10, 10);
    assert.equal(at(9), "criticalFailure");  //DC-11
    assert.equal(at(10), "criticalFailure"); //DC-10, the boundary is inclusive
    assert.equal(at(11), "failure");         //DC-9
    assert.equal(at(19), "failure");         //DC-1
    assert.equal(at(20), "success");         //DC
    assert.equal(at(29), "success");         //DC+9
    assert.equal(at(30), "criticalSuccess"); //DC+10, the boundary is inclusive
});

//Natural 1 and natural 20 shift the result one step, and cannot push past the ends

test("successTable: a natural 20 upgrades the tier it would otherwise land in", () => {
    //DC 20, no modifier: a 20 totals 20, a bare success, upgraded to critical
    assert.equal(successTable(20, 0, 20), "criticalSuccess");
    //DC 29: a 20 totals 20, a failure, upgraded to success
    assert.equal(successTable(29, 0, 20), "success");
    //DC 40: a 20 totals 20, a critical failure, upgraded to failure
    assert.equal(successTable(40, 0, 20), "failure");
});

test("successTable: a natural 1 downgrades the tier it would otherwise land in", () => {
    //DC 5, +20 modifier: a 1 totals 21, a critical success, downgraded to success
    assert.equal(successTable(5, 20, 1), "success");
    //DC 10, +10 modifier: a 1 totals 11, a success, downgraded to failure
    assert.equal(successTable(10, 10, 1), "failure");
    //DC 12, +10 modifier: a 1 totals 11, a failure, downgraded to critical failure
    assert.equal(successTable(12, 10, 1), "criticalFailure");
});

test("successTable: a natural 20 on an already-critical success stays there", () => {
    //no fifth tier above critical success
    assert.equal(successTable(5, 0, 20), "criticalSuccess");
});

test("successTable: a natural 1 on an already-critical failure stays there", () => {
    //no tier below critical failure
    assert.equal(successTable(30, 0, 1), "criticalFailure");
});

//critThreshold: the keen trait lets a lower face count as the upgrading roll

test("successTable: a lowered crit threshold upgrades a result that already succeeded", () => {
    //keen (threshold 19): DC 19 with no modifier, a 19 meets the DC and is upgraded to critical
    assert.equal(successTable(19, 0, 19, 19), "criticalSuccess");
    //a 20 still upgrades at the lowered threshold, from success to critical
    assert.equal(successTable(20, 0, 20, 19), "criticalSuccess");
    //an 18 is below the threshold and gets no upgrade
    assert.equal(successTable(20, 0, 18, 19), "failure");
});

test("successTable: a lowered crit threshold has no effect on a result that missed", () => {
    //the keen rune: "no effect on a 19 if the result would be a failure"
    assert.equal(successTable(20, 0, 19, 19), "failure");
    //a natural 20 is not gated the same way: it upgrades whatever the total was
    assert.equal(successTable(29, 0, 20, 19), "success");
});

test("successTable: a threshold of 1 never also applies the natural-1 downgrade", () => {
    //the if/else means face 1 takes the threshold branch only, never both
    assert.equal(successTable(20, 10, 1, 1), "failure");
    //and it upgrades there only when the total met the DC
    assert.equal(successTable(11, 10, 1, 1), "criticalSuccess");
});

//Guards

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
    //faces 2..19 exclude the natural 1 and 20 special cases, which deliberately break monotonicity
    for (let dc = 10; dc <= 30; dc += 5) {
        for (let face = 3; face <= 19; face++) {
            const lower = rank[successTable(dc, 5, face - 1)];
            const higher = rank[successTable(dc, 5, face)];
            assert.ok(higher >= lower, `DC ${dc}: face ${face} ranked below face ${face - 1}`);
        }
    }
});
