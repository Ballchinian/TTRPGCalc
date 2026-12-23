import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { startTurn } from "../../../../modules/encounter/turn.ts";
import { hero, foe, find } from "./fixtures.js";

describe("starting a turn", () => {
    const applied = (type, actorId, appliedRound = 1) => ({
        slug: "frightened", value: 1,
        duration: { type, actorId, actorName: "Valeros", appliedRound },
    });

    test("the previous actor's attack penalty and spent riders clear", () => {
        const previous = hero({ mapAttacks: 2, spentRiders: ["trait:flourish"] });
        const { combatants } = startTurn({ combatants: [previous, foe()], round: 1, actorId: "f1", previousActorId: "h1" });
        assert.equal(find(combatants, "h1").mapAttacks, 0);
        assert.deepEqual(find(combatants, "h1").spentRiders, []);
    });

    test("a condition timed to the applier's next turn is reported when that turn arrives", () => {
        const target = foe({ effects: [applied("endOfNextTurn", "h1", 1)] });
        const { expiring } = startTurn({ combatants: [hero(), target], round: 2, actorId: "h1" });
        assert.equal(expiring.length, 1);
        assert.equal(expiring[0].charId, "f1");
    });

    test("it is not reported in the round it was applied in", () => {
        const target = foe({ effects: [applied("endOfNextTurn", "h1", 2)] });
        assert.deepEqual(startTurn({ combatants: [hero(), target], round: 2, actorId: "h1" }).expiring, []);
    });

    test("a sustained condition is reported as sustainable rather than as gone", () => {
        const target = foe({ effects: [applied("sustained", "h1", 1)] });
        const { expiring } = startTurn({ combatants: [hero(), target], round: 2, actorId: "h1" });
        assert.equal(expiring[0].sustained, true);
    });

    test("one timed to the start of the applier's turn is already over when it is reported", () => {
        const target = foe({ effects: [applied("startOfNextTurn", "h1", 1)] });
        const { expiring } = startTurn({ combatants: [hero(), target], round: 2, actorId: "h1" });
        assert.equal(expiring[0].expiresNow, true);
    });

    test("one timed to the afflicted creature's own turn waits for that creature", () => {
        const target = foe({ effects: [{ slug: "frightened", value: 1, duration: { type: "startOfTargetTurn", appliedRound: 1 } }] });
        assert.deepEqual(startTurn({ combatants: [hero(), target], round: 2, actorId: "h1" }).expiring, []);
        assert.equal(startTurn({ combatants: [hero(), target], round: 2, actorId: "f1" }).expiring.length, 1);
    });

    test("nothing is reported when automatic tracking is off", () => {
        const target = foe({ effects: [applied("endOfNextTurn", "h1", 1)] });
        const { expiring } = startTurn({
            combatants: [hero(), target], round: 2, actorId: "h1",
            settings: { autoDecrementConditions: false },
        });
        assert.deepEqual(expiring, []);
    });
});
