import { test } from "node:test";
import assert from "node:assert/strict";
import { rollAdjustment, keptRoll, rollCount, faceWeights, FORTUNE, MISFORTUNE } from "../../../modules/actions/fortune.js";
import likelihoodTable from "../../../utility/likelihoodTable.js";
import { MULTIPLIER_TABLE } from "../../../data/outcomeDefs.js";

/*
    Rolling twice changes the odds without changing a single modifier, so the averaged modes have to
    reweight the die rather than count faces. A wrong weighting here is invisible: every number still
    looks plausible, it is just the wrong hit rate for the whole fight.
*/

const D20 = 20;

test("rollAdjustment: fortune and misfortune cancel rather than stacking", () => {
    assert.equal(rollAdjustment({ fortune: true, misfortune: false }), FORTUNE);
    assert.equal(rollAdjustment({ fortune: false, misfortune: true }), MISFORTUNE);
    assert.equal(rollAdjustment({ fortune: true, misfortune: true }), null, "under both you roll once");
    assert.equal(rollAdjustment({}), null);
});

test("rollCount: an adjustment asks for a second d20, nothing else does", () => {
    assert.equal(rollCount(null), 1);
    assert.equal(rollCount(FORTUNE), 2);
    assert.equal(rollCount(MISFORTUNE), 2);
});

test("keptRoll: fortune keeps the higher face and misfortune the lower", () => {
    assert.equal(keptRoll(FORTUNE, [4, 17]), 17);
    assert.equal(keptRoll(MISFORTUNE, [4, 17]), 4);
    assert.equal(keptRoll(null, [9]), 9);
});

//--- The reweighted die the averaged modes read ---

test("faceWeights: an unadjusted die is flat", () => {
    const { weights, total } = faceWeights(null);
    assert.equal(total, D20);
    for (let face = 1; face <= D20; face++) assert.equal(weights[face], 1);
});

test("faceWeights: every distribution still adds up to the whole die", () => {
    for (const adjust of [null, FORTUNE, MISFORTUNE]) {
        const { weights, total } = faceWeights(adjust);
        assert.equal(weights.slice(1).reduce((s, w) => s + w, 0), total, `${adjust} does not sum to its total`);
    }
});

test("faceWeights: fortune leans on the high faces and misfortune on the low ones", () => {
    const fortune = faceWeights(FORTUNE).weights;
    const misfortune = faceWeights(MISFORTUNE).weights;
    //Keeping the better of two rolls lands on a 20 in 39 of the 400 pairs, and on a 1 in exactly 1
    assert.equal(fortune[20], 39);
    assert.equal(fortune[1], 1);
    //Misfortune is that distribution read backwards
    assert.equal(misfortune[1], 39);
    assert.equal(misfortune[20], 1);
    for (let face = 1; face <= D20; face++) assert.equal(fortune[face], misfortune[D20 + 1 - face]);
});

//--- What that does to a check ---

test("likelihoodTable: fortune raises the hit rate, misfortune lowers it", () => {
    const plain = likelihoodTable(20, 5, MULTIPLIER_TABLE, 20, 0, null);
    const lucky = likelihoodTable(20, 5, MULTIPLIER_TABLE, 20, 0, FORTUNE);
    const cursed = likelihoodTable(20, 5, MULTIPLIER_TABLE, 20, 0, MISFORTUNE);
    assert.ok(lucky.totalAvgMultiplier > plain.totalAvgMultiplier);
    assert.ok(cursed.totalAvgMultiplier < plain.totalAvgMultiplier);
    assert.ok(lucky.chanceOfOutcome.criticalSuccess > plain.chanceOfOutcome.criticalSuccess);
    assert.ok(cursed.chanceOfOutcome.criticalFailure > plain.chanceOfOutcome.criticalFailure);
});

test("likelihoodTable: an adjusted distribution still adds up to 1", () => {
    for (const adjust of [FORTUNE, MISFORTUNE]) {
        const { chanceOfOutcome } = likelihoodTable(22, 6, MULTIPLIER_TABLE, 20, 0, adjust);
        const total = Object.values(chanceOfOutcome).reduce((s, v) => s + v, 0);
        assert.ok(Math.abs(total - 1) < 1e-9, `${adjust} chances sum to ${total}`);
    }
});

test("likelihoodTable: fortune and misfortune are mirror images of each other", () => {
    //A DC that needs an 11 is symmetric about the middle of the die, so the two swap places exactly
    const lucky = likelihoodTable(11, 0, MULTIPLIER_TABLE, 20, 0, FORTUNE);
    const cursed = likelihoodTable(11, 0, MULTIPLIER_TABLE, 20, 0, MISFORTUNE);
    assert.ok(Math.abs(lucky.chanceOfOutcome.success + lucky.chanceOfOutcome.criticalSuccess
        - (cursed.chanceOfOutcome.failure + cursed.chanceOfOutcome.criticalFailure)) < 1e-9);
});

test("likelihoodTable: leaving the adjustment out is the same as passing none", () => {
    const implicit = likelihoodTable(18, 4, MULTIPLIER_TABLE);
    const explicit = likelihoodTable(18, 4, MULTIPLIER_TABLE, 20, 0, null);
    assert.deepEqual(implicit, explicit);
});
