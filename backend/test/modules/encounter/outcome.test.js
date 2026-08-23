import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { isOut, isOver, standing, outcomeOf, OUT_RULES } from "../../../modules/encounter/outcome.js";

/*
    Nothing in the app has ever decided when a fight stops, because live a person sees the zero and
    stops playing. Rounds to kill, damage taken and how often the party wins are the answers to the
    fear question and to both build questions, and none of them exists until a run knows how to end.
*/

const at = (hp, overrides = {}) => ({
    id: "c1", side: "foe", name: "Goblin", effects: [],
    stats: { currentHealth: hp, maxHealth: 40 }, ...overrides,
});
const heroAt = (hp, overrides = {}) => at(hp, { id: "h1", side: "hero", name: "Valeros", ...overrides });

describe("out at zero, which is what a person at the table does", () => {
    test("a creature on hit points is still in", () => {
        assert.equal(isOut(at(1)), false);
    });

    test("a creature at zero is out", () => {
        assert.equal(isOut(at(0)), true);
    });

    test("and so is one taken below zero", () => {
        assert.equal(isOut(at(-6)), true);
    });

    test("a creature that is not there at all counts as out rather than crashing the loop", () => {
        assert.equal(isOut(undefined), true);
    });
});

describe("out at dying, for anyone who wants the recovery checks", () => {
    const rule = OUT_RULES.DYING;

    test("zero hit points alone is not out under this rule", () => {
        assert.equal(isOut(at(0), rule), false);
    });

    test("unconscious is out", () => {
        assert.equal(isOut(at(0, { effects: [{ slug: "unconscious", value: 1 }] }), rule), true);
    });

    test("dying 4 is death, so it is out however the hit points read", () => {
        assert.equal(isOut(at(5, { effects: [{ slug: "dying", value: 4 }] }), rule), true);
    });

    test("dying 3 is still fighting for it", () => {
        assert.equal(isOut(at(0, { effects: [{ slug: "dying", value: 3 }] }), rule), false);
    });
});

describe("when the fight is over", () => {
    test("it is not over while both sides have someone standing", () => {
        assert.equal(isOver([heroAt(10), at(10)]), false);
    });

    test("it is over when one side is entirely down", () => {
        assert.equal(isOver([heroAt(10), at(0)]), true);
    });

    test("one of several foes down does not end it", () => {
        assert.equal(isOver([heroAt(10), at(0), at(5, { id: "f2" })]), false);
    });

    test("standing counts who is left rather than who started", () => {
        assert.deepEqual(standing([heroAt(10), at(0), at(5, { id: "f2" })], "foe").map(c => c.id), ["f2"]);
    });
});

describe("what a finished run is called", () => {
    const outcome = (combatants, round = 3, roundCap = 10) => outcomeOf({ combatants, round, roundCap });

    test("a fight still going is ongoing, not a draw", () => {
        assert.equal(outcome([heroAt(10), at(10)]), "ongoing");
    });

    test("the foes down is a win", () => {
        assert.equal(outcome([heroAt(10), at(0)]), "heroesWin");
    });

    test("the heroes down is a loss", () => {
        assert.equal(outcome([heroAt(0), at(10)]), "foesWin");
    });

    test("both sides down in the same exchange is nobody's win", () => {
        assert.equal(outcome([heroAt(0), at(0)]), "mutualDefeat");
    });

    test("a fight that reaches the cap is unfinished, not a loss", () => {
        //Averaging it in as a loss would be a lie about a fight that was still going
        assert.equal(outcome([heroAt(10), at(10)], 11, 10), "unfinished");
    });
});
