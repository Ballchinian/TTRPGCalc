import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { endTurn } from "../../../../modules/encounter/turn.ts";
import { hero, foe, burning, scared, fixedRng, ALWAYS_FAILS, ALWAYS_RECOVERS, find, hpOf, turnEnd, roundEnd } from "./fixtures.js";

describe("ending a turn", () => {
    test("its persistent damage lands", () => {
        const { combatants } = turnEnd([hero({ effects: [burning(5)] }), foe()]);
        assert.equal(hpOf(combatants, "h1"), 35);
    });

    test("its frightened steps down", () => {
        const { combatants } = turnEnd([hero({ effects: [scared(3)] }), foe()]);
        assert.equal(find(combatants, "h1").effects[0].value, 2);
    });

    test("a frightened 1 falls off rather than sitting at zero", () => {
        const { combatants } = turnEnd([hero({ effects: [scared(1)] }), foe()]);
        assert.deepEqual(find(combatants, "h1").effects, []);
    });

    test("a passing recovery check clears the condition, after its damage has landed", () => {
        const { combatants, flatChecks } = turnEnd([hero({ effects: [burning(5)] }), foe()], { rng: ALWAYS_RECOVERS });
        assert.equal(hpOf(combatants, "h1"), 35, "the damage still landed");
        assert.deepEqual(find(combatants, "h1").effects, []);
        assert.equal(flatChecks[0].recovered, true);
        assert.equal(flatChecks[0].charName, "Valeros");
    });

    test("a failing check leaves it burning", () => {
        const { combatants, flatChecks } = turnEnd([hero({ effects: [burning(5)] }), foe()]);
        assert.equal(find(combatants, "h1").effects.length, 1);
        assert.equal(flatChecks[0].recovered, false);
    });

    test("a custom recovery DC is respected", () => {
        const { flatChecks } = turnEnd([hero({ effects: [burning(5, 20)] }), foe()], { rng: fixedRng(19) });
        assert.equal(flatChecks[0].dc, 20);
        assert.equal(flatChecks[0].recovered, false);
    });

    test("nobody else ticks with it", () => {
        const { combatants } = turnEnd([hero(), foe({ effects: [burning(5), scared(3)] })]);
        assert.equal(hpOf(combatants, "f1"), 40);
        assert.equal(find(combatants, "f1").effects.find(e => e.slug === "frightened").value, 3);
    });

    test("the turn's own conditions clear from everyone, not only the creature leaving", () => {
        const fleeting = { slug: "off-guard", value: 1, duration: { type: "currentTurn" } };
        const { combatants } = turnEnd([hero({ effects: [fleeting] }), foe({ effects: [fleeting] })]);
        assert.deepEqual(find(combatants, "h1").effects, []);
        assert.deepEqual(find(combatants, "f1").effects, []);
    });

    test("nothing ticks when automatic tracking is off", () => {
        const { combatants } = turnEnd([hero({ effects: [burning(5), scared(3)] }), foe()], {
            settings: { autoDecrementConditions: false },
        });
        assert.equal(hpOf(combatants, "h1"), 40);
        assert.equal(find(combatants, "h1").effects.find(e => e.slug === "frightened").value, 3);
    });
});

describe("the boundary between a turn end and a round end", () => {
    test("a creature that took its turn is left alone by the round end", () => {
        const afterTurn = turnEnd([hero({ effects: [burning(5)] }), foe()]).combatants;
        const { combatants } = roundEnd(afterTurn);
        assert.equal(hpOf(combatants, "h1"), 35, "the burn landed once, not twice");
    });

    test("a creature the order never reached is swept up by the round end", () => {
        const { combatants } = roundEnd([hero(), foe({ effects: [burning(5)] })]);
        assert.equal(hpOf(combatants, "f1"), 35);
    });

    test("the stamp is cleared by the round end, so the next round ticks again", () => {
        const afterTurn = turnEnd([hero({ effects: [burning(5)] }), foe()]).combatants;
        const afterRound = roundEnd(afterTurn).combatants;
        assert.equal(find(afterRound, "h1").turnEndedRound, null);
        const nextRound = endTurn({ combatants: afterRound, round: 2, actorId: "h1", rng: ALWAYS_FAILS }).combatants;
        assert.equal(hpOf(nextRound, "h1"), 30);
    });

    test("ending the same turn twice in one round ticks once", () => {
        const once = turnEnd([hero({ effects: [burning(5)] }), foe()]).combatants;
        const twice = turnEnd(once).combatants;
        assert.equal(hpOf(twice, "h1"), 35);
    });

    test("both sets of recovery checks are reported when a round ends on a turn", () => {
        const both = [hero({ effects: [burning(5)] }), foe({ effects: [burning(3)] })];
        const fromTurn = turnEnd(both);
        const fromRound = roundEnd(fromTurn.combatants);
        assert.equal(fromTurn.flatChecks.length, 1);
        assert.equal(fromRound.flatChecks.length, 1, "the creature the turn missed rolls at the round end");
    });
});
