import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { hero, foe, burning, scared, find, hpOf, roundEnd } from "./fixtures.js";

describe("what a round end resets", () => {
    test("it advances the round", () => {
        assert.equal(roundEnd([hero(), foe()]).round, 2);
    });

    test("everyone gets their actions back and the attack penalty clears", () => {
        const spent = hero({ actionsRemaining: [false, false, false], mapAttacks: 2, spentRiders: ["trait:flourish"] });
        const { combatants } = roundEnd([spent, foe()]);
        assert.deepEqual(find(combatants, "h1").actionsRemaining, [true, true, true]);
        assert.equal(find(combatants, "h1").mapAttacks, 0);
        assert.deepEqual(find(combatants, "h1").spentRiders, []);
    });

    test("both parties tick in the same round end", () => {
        const { combatants } = roundEnd([hero({ effects: [burning(5)] }), foe({ effects: [burning(3)] })]);
        assert.equal(hpOf(combatants, "h1"), 35);
        assert.equal(hpOf(combatants, "f1"), 37);
    });
});

describe("durations at the round end", () => {
    const withEffect = (effect) => roundEnd([hero({ effects: [effect] }), foe()]).combatants;
    const effectsOf = (effect) => find(withEffect(effect), "h1").effects;

    test("a counted duration loses a round and survives while it has one left", () => {
        const left = effectsOf({ slug: "slowed", value: 1, duration: { type: "rounds", remaining: 2 } });
        assert.equal(left[0].duration.remaining, 1);
    });

    test("a counted duration on its last round falls off", () => {
        assert.deepEqual(effectsOf({ slug: "quickened", value: 1, duration: { type: "rounds", remaining: 1 } }), []);
    });

    test("an end-of-round condition is always gone by the next round", () => {
        assert.deepEqual(effectsOf({ slug: "quickened", value: 1, duration: { type: "endOfRound" } }), []);
    });

    test("a condition tied to the current turn does not survive the round either", () => {
        assert.deepEqual(effectsOf({ slug: "quickened", value: 1, duration: { type: "currentTurn" } }), []);
    });

    test("durations that end on someone's turn are left for that turn to handle", () => {
        for (const type of ["endOfNextTurn", "startOfNextTurn", "sustained", "startOfTargetTurn"]) {
            assert.equal(effectsOf({ slug: "frightened", value: 1, duration: { type } }).length, 1, type);
        }
    });

    test("a manual condition stays until someone removes it", () => {
        assert.equal(effectsOf({ slug: "frightened", value: 1, duration: { type: "manual" } }).length, 1);
    });

    test("a condition with an unrecognised duration is dropped rather than left forever", () => {
        assert.deepEqual(effectsOf({ slug: "frightened", value: 1, duration: { type: "whenever" } }), []);
    });

    test("nothing ticks at all when automatic tracking is off", () => {
        const { combatants } = roundEnd([hero({ effects: [scared(3)] }), foe()], {
            settings: { autoDecrementConditions: false },
        });
        assert.equal(find(combatants, "h1").effects[0].value, 3);
    });
});
