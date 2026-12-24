import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { beginTurn, spendActions } from "../../../../modules/encounter/turn.ts";
import { hero, foe, find, roundEnd } from "./fixtures.js";

describe("actions lost to slowed and stunned", () => {
    const nextTurnOf = (char) =>
        find(beginTurn({ combatants: roundEnd([char, foe()]).combatants, round: 2, actorId: "h1" }), "h1");
    const withCondition = (effect) => nextTurnOf(hero({ effects: [effect] }));
    const openActions = (char) => char.actionsRemaining.filter(Boolean).length;

    test("a creature with neither keeps all three", () => {
        assert.equal(openActions(nextTurnOf(hero())), 3);
    });

    test("slowed costs its value in actions and does not wear off", () => {
        const after = withCondition({ slug: "slowed", value: 1, duration: { type: "manual" } });
        assert.equal(openActions(after), 2);
        assert.equal(after.effects.find(e => e.slug === "slowed").value, 1);
    });

    test("stunned costs its value in actions and is spent doing so", () => {
        const after = withCondition({ slug: "stunned", value: 2, duration: { type: "manual" } });
        assert.equal(openActions(after), 1);
        assert.equal(after.effects.find(e => e.slug === "stunned"), undefined);
    });

    test("stunned larger than a turn is only partly paid off", () => {
        const after = withCondition({ slug: "stunned", value: 5, duration: { type: "manual" } });
        assert.equal(openActions(after), 0);
        assert.equal(after.effects.find(e => e.slug === "stunned").value, 2);
    });

    test("slowed and stunned do not stack: the higher value is what is lost", () => {
        const char = hero({ effects: [
            { slug: "slowed", value: 1, duration: { type: "manual" } },
            { slug: "stunned", value: 2, duration: { type: "manual" } },
        ] });
        assert.equal(openActions(nextTurnOf(char)), 1);
    });

    test("slowed higher than stunned still only reduces stunned by what was lost", () => {
        const char = hero({ effects: [
            { slug: "slowed", value: 2, duration: { type: "manual" } },
            { slug: "stunned", value: 1, duration: { type: "manual" } },
        ] });
        const after = nextTurnOf(char);
        assert.equal(openActions(after), 1);
        assert.equal(after.effects.find(e => e.slug === "stunned"), undefined);
    });

    test("quickened hands out a fourth action", () => {
        assert.equal(openActions(withCondition({ slug: "quickened", value: 1, duration: { type: "manual" } })), 4);
    });

    test("quickened is granted before slowed takes one away", () => {
        const char = hero({ effects: [
            { slug: "quickened", value: 1, duration: { type: "manual" } },
            { slug: "slowed", value: 1, duration: { type: "manual" } },
        ] });
        assert.equal(openActions(nextTurnOf(char)), 3);
    });

    test("a creature that loses quickened drops back to three", () => {
        const char = hero({ effects: [{ slug: "quickened", value: 1, duration: { type: "rounds", remaining: 1 } }] });
        assert.equal(openActions(nextTurnOf(char)), 3);
    });
});

test("spendActions takes them off the end, the way the card does", () => {
    const { combatants } = spendActions({ combatants: [hero()], actorId: "h1", cost: 2 });
    assert.deepEqual(find(combatants, "h1").actionsRemaining, [true, false, false]);
});

test("spendActions cannot go below nothing left", () => {
    const { combatants } = spendActions({ combatants: [hero({ actionsRemaining: [false, false, true] })], actorId: "h1", cost: 3 });
    assert.deepEqual(find(combatants, "h1").actionsRemaining, [false, false, false]);
});
