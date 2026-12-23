import { test } from "node:test";
import assert from "node:assert/strict";
import likelihoodTable from "../../utility/likelihoodTable.ts";
import successTable from "../../utility/successTable.ts";
import { MULTIPLIER_TABLE, BASIC_SAVE_MULTIPLIER_TABLE, OUTCOME_KEYS } from "../../data/outcomeDefs.ts";

const D20_FACES = 20;
const sum = probs => OUTCOME_KEYS.reduce((s, k) => s + (probs[k] ?? 0), 0);

test("likelihoodTable: agrees with successTable on every face, DC and modifier", () => {
    for (let dc = 5; dc <= 40; dc += 3) {
        for (let mod = -5; mod <= 25; mod += 3) {
            const expected = { criticalSuccess: 0, success: 0, failure: 0, criticalFailure: 0 };
            for (let face = 1; face <= D20_FACES; face++) {
                expected[successTable(dc, mod, face)]++;
            }
            const { chanceOfOutcome } = likelihoodTable(dc, mod, MULTIPLIER_TABLE);
            OUTCOME_KEYS.forEach(key => {
                assert.equal(
                    chanceOfOutcome[key], expected[key] / D20_FACES,
                    `DC ${dc} mod ${mod} ${key}: table says ${chanceOfOutcome[key]}, faces say ${expected[key] / D20_FACES}`,
                );
            });
        }
    }
});

test("likelihoodTable: agrees with successTable at a lowered crit threshold too", () => {
    for (let dc = 10; dc <= 30; dc += 5) {
        const expected = { criticalSuccess: 0, success: 0, failure: 0, criticalFailure: 0 };
        for (let face = 1; face <= D20_FACES; face++) expected[successTable(dc, 5, face, 19)]++;
        const { chanceOfOutcome } = likelihoodTable(dc, 5, MULTIPLIER_TABLE, 19);
        OUTCOME_KEYS.forEach(key => assert.equal(chanceOfOutcome[key], expected[key] / D20_FACES, `DC ${dc} ${key}`));
    }
});

test("likelihoodTable: the four probabilities always account for the whole die", () => {
    for (let dc = 0; dc <= 45; dc += 5) {
        for (let mod = -10; mod <= 30; mod += 5) {
            const { chanceOfOutcome } = likelihoodTable(dc, mod, MULTIPLIER_TABLE);
            assert.equal(Math.round(sum(chanceOfOutcome) * 1e9) / 1e9, 1, `DC ${dc} mod ${mod}`);
        }
    }
});

test("likelihoodTable: every probability is a whole number of die faces", () => {
    const { chanceOfOutcome } = likelihoodTable(23, 7, MULTIPLIER_TABLE);
    OUTCOME_KEYS.forEach(key => {
        const faces = chanceOfOutcome[key] * D20_FACES;
        assert.equal(faces, Math.round(faces), `${key} covers a fractional face`);
    });
});

test("likelihoodTable: a DC nothing can miss still fails on a natural 1", () => {
    const { chanceOfOutcome } = likelihoodTable(1, 20, MULTIPLIER_TABLE);
    assert.equal(chanceOfOutcome.criticalSuccess, 0.95);
    assert.equal(chanceOfOutcome.success, 0.05);
    assert.equal(chanceOfOutcome.failure, 0);
    assert.equal(chanceOfOutcome.criticalFailure, 0);
});

test("likelihoodTable: a DC nothing can reach still succeeds on a natural 20", () => {
    const { chanceOfOutcome } = likelihoodTable(50, 0, MULTIPLIER_TABLE);
    assert.equal(chanceOfOutcome.criticalFailure, 0.95);
    assert.equal(chanceOfOutcome.failure, 0.05);
    assert.equal(chanceOfOutcome.criticalSuccess, 0);
});

test("likelihoodTable: an even DC splits the die where the arithmetic says it should", () => {
    //Face 11 meets the DC exactly, and the natural 20 upgrades a total of DC+9
    const { chanceOfOutcome } = likelihoodTable(21, 10, MULTIPLIER_TABLE);
    assert.equal(chanceOfOutcome.criticalSuccess, 1 / 20);
    assert.equal(chanceOfOutcome.success, 9 / 20);
    assert.equal(chanceOfOutcome.failure, 9 / 20);
    assert.equal(chanceOfOutcome.criticalFailure, 1 / 20);
});

test("likelihoodTable: the average multiplier is the probability-weighted table value", () => {
    const { chanceOfOutcome, totalAvgMultiplier } = likelihoodTable(21, 10, MULTIPLIER_TABLE);
    const expected = OUTCOME_KEYS.reduce((s, k) => s + chanceOfOutcome[k] * MULTIPLIER_TABLE[k], 0);
    assert.equal(totalAvgMultiplier, expected);
    //9/20 hits at 1x plus 1/20 criticals at 2x
    assert.equal(totalAvgMultiplier, 0.55);
});

test("likelihoodTable: a save uses the target's point of view, so a critical failure is the double", () => {
    const { totalAvgMultiplier } = likelihoodTable(50, 0, BASIC_SAVE_MULTIPLIER_TABLE);
    //0.95 critical failures at 2x plus 0.05 failures at 1x
    assert.equal(Math.round(totalAvgMultiplier * 100) / 100, 1.95);

    const easy = likelihoodTable(1, 20, BASIC_SAVE_MULTIPLIER_TABLE);
    //0.95 critical successes at 0x plus 0.05 successes at 0.5x
    assert.equal(Math.round(easy.totalAvgMultiplier * 100) / 100, 0.03);
});

test("likelihoodTable: a harder DC never raises the attacker's expected multiplier", () => {
    let previous = Infinity;
    for (let dc = 5; dc <= 45; dc++) {
        const { totalAvgMultiplier } = likelihoodTable(dc, 10, MULTIPLIER_TABLE);
        assert.ok(totalAvgMultiplier <= previous, `DC ${dc} beat the expected multiplier of DC ${dc - 1}`);
        previous = totalAvgMultiplier;
    }
});

test("likelihoodTable: a point of modifier is worth the same as a point off the DC", () => {
    const a = likelihoodTable(25, 8, MULTIPLIER_TABLE);
    const b = likelihoodTable(24, 7, MULTIPLIER_TABLE);
    assert.deepEqual(a.chanceOfOutcome, b.chanceOfOutcome);
    assert.equal(a.totalAvgMultiplier, b.totalAvgMultiplier);
});

test("likelihoodTable: an unlisted outcome contributes nothing to the multiplier", () => {
    const { totalAvgMultiplier } = likelihoodTable(20, 5, { criticalSuccess: 3 });
    assert.ok(Number.isFinite(totalAvgMultiplier));
    const critChance = likelihoodTable(20, 5, MULTIPLIER_TABLE).chanceOfOutcome.criticalSuccess;
    assert.ok(Math.abs(totalAvgMultiplier - critChance * 3) < 1e-9);
});
