import { test } from "node:test";
import assert from "node:assert/strict";
import { incapacitationShift, incapacitationCeiling } from "../../../modules/actions/incapacitation.ts";
import successTable from "../../../utility/successTable.ts";
import likelihoodTable from "../../../utility/likelihoodTable.ts";
import { BASIC_SAVE_MULTIPLIER_TABLE } from "../../../data/outcomeDefs.ts";

const shift = (overrides) => incapacitationShift({ incapacitation: true, actorLevel: 10, ...overrides });

test("incapacitationCeiling: a spell reaches twice the rank it was cast at", () => {
    assert.equal(incapacitationCeiling(5, 20), 10);
});

test("incapacitationCeiling: an ability with no rank reaches the creature's own level", () => {
    assert.equal(incapacitationCeiling(null, 9), 9);
    assert.equal(incapacitationCeiling(undefined, 1), 1);
    assert.equal(incapacitationCeiling(undefined, undefined), 1, "an unrecorded level still counts as 1");
});

test("incapacitationShift: a creature ability bites up to the user's own level", () => {
    assert.equal(shift({ actorLevel: 5, targetLevel: 5 }), 0);
    assert.equal(shift({ actorLevel: 5, targetLevel: 6 }), 1);
});

test("incapacitationShift: a target of more than twice the rank shrugs one degree off", () => {
    assert.equal(shift({ castRank: 3, targetLevel: 6 }), 0);
    assert.equal(shift({ castRank: 3, targetLevel: 7 }), 1);
});

test("incapacitationShift: heightening the spell raises the level it still bites at", () => {
    assert.equal(shift({ castRank: 3, targetLevel: 10 }), 1);
    assert.equal(shift({ castRank: 5, targetLevel: 10 }), 0, "cast at 5th it reaches level 10");
});

test("incapacitationShift: an action without the trait never shifts anything", () => {
    assert.equal(incapacitationShift({ incapacitation: false, castRank: 1, targetLevel: 20 }), 0);
});

test("incapacitationShift: a target with no level recorded is left alone rather than guessed at", () => {
    assert.equal(shift({ castRank: 1, targetLevel: undefined }), 0);
});

test("successTable: a positive shift moves the roller one degree in their favour", () => {
    assert.equal(successTable(20, 5, 10, 20, 0), "failure");
    assert.equal(successTable(20, 5, 10, 20, 1), "success");
});

test("successTable: a shift cannot push past critical success or below critical failure", () => {
    assert.equal(successTable(10, 20, 20, 20, 1), "criticalSuccess");
    assert.equal(successTable(40, 0, 1, 20, -1), "criticalFailure");
});

test("successTable: the shift lands after the nat-1 downgrade, not instead of it", () => {
    assert.equal(successTable(2, 10, 1, 20, 0), "failure");
    assert.equal(successTable(2, 10, 1, 20, 1), "success");
});

test("likelihoodTable: shifting a save distribution moves the expected damage down", () => {
    const plain = likelihoodTable(20, 5, BASIC_SAVE_MULTIPLIER_TABLE, 20, 0);
    const shifted = likelihoodTable(20, 5, BASIC_SAVE_MULTIPLIER_TABLE, 20, 1);
    assert.ok(shifted.totalAvgMultiplier < plain.totalAvgMultiplier, "a better save takes less damage");
    assert.ok(shifted.chanceOfOutcome.criticalSuccess > plain.chanceOfOutcome.criticalSuccess);
    assert.equal(shifted.chanceOfOutcome.criticalFailure, 0, "nothing can be a critical failure once it improves");
});

test("likelihoodTable: the chances still add up to 1 after a shift", () => {
    const { chanceOfOutcome } = likelihoodTable(18, 3, BASIC_SAVE_MULTIPLIER_TABLE, 20, 1);
    const total = Object.values(chanceOfOutcome).reduce((s, v) => s + v, 0);
    assert.ok(Math.abs(total - 1) < 1e-9);
});
