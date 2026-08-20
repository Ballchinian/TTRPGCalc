import { test } from "node:test";
import assert from "node:assert/strict";
import { incapacitationShift, incapacitationCeiling } from "../../../modules/actions/incapacitation.js";
import successTable from "../../../utility/successTable.js";
import likelihoodTable from "../../../utility/likelihoodTable.js";
import { BASIC_SAVE_MULTIPLIER_TABLE } from "../../../data/outcomeDefs.js";

/*
    Incapacitation is the rule that decides whether a low-rank save spell is a boss-killer or a wasted
    action. Without it the app reports durations and damage that will not happen at the table, so the
    threshold and which direction the shift runs are both worth pinning down.
*/

const shift = (overrides) => incapacitationShift({ incapacitation: true, actorLevel: 10, ...overrides });

test("incapacitationCeiling: a spell reaches twice the rank it was cast at", () => {
    assert.equal(incapacitationCeiling(5, 20), 10);
});

test("incapacitationCeiling: an ability with no rank reaches the creature's own level", () => {
    //Not half of it: PF2e reads the level of a non-spell effect directly, so odd levels do not round
    assert.equal(incapacitationCeiling(null, 9), 9);
    assert.equal(incapacitationCeiling(undefined, 1), 1);
    assert.equal(incapacitationCeiling(undefined, undefined), 1, "an unrecorded level still counts as 1");
});

test("incapacitationShift: a creature ability bites up to the user's own level", () => {
    //A level 5 creature's ability works on a level 5 target and is shrugged off by a level 6 one
    assert.equal(shift({ actorLevel: 5, targetLevel: 5 }), 0);
    assert.equal(shift({ actorLevel: 5, targetLevel: 6 }), 1);
});

test("incapacitationShift: a target of more than twice the rank shrugs one degree off", () => {
    //A 3rd-rank spell covers up to level 6; level 7 is where it stops working properly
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

//--- What the shift does once it reaches the tables ---

test("successTable: a positive shift moves the roller one degree in their favour", () => {
    //15 against DC 20 is a failure; the shift makes it a success
    assert.equal(successTable(20, 5, 10, 20, 0), "failure");
    assert.equal(successTable(20, 5, 10, 20, 1), "success");
});

test("successTable: a shift cannot push past critical success or below critical failure", () => {
    assert.equal(successTable(10, 20, 20, 20, 1), "criticalSuccess");
    assert.equal(successTable(40, 0, 1, 20, -1), "criticalFailure");
});

test("successTable: the shift lands after the nat-1 downgrade, not instead of it", () => {
    //11 against DC 2 is a success, the nat 1 drops it to a failure, and the shift lifts it back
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
