import { test, describe } from "node:test";
import assert from "node:assert/strict";
import Action from "../../models/actionModel.ts";
import { startTurn } from "../../modules/encounter/turn.ts";
import { actor, target, resolve } from "../modules/resolveActionHelper/resolveActionHelper/fixtures.js";

const spellLasting = (type) => new Action({
    playerID: "507f1f77bcf86cd799439011",
    name: "Hobble", type: "automatic", category: "spell", targetType: "single",
    outcomes: { success: { effects: [{ type: "addCondition", condition: "clumsy", adjustBy: 1, duration: { type } }] } },
});

describe("how long a saved spell's condition lasts", () => {
    const PROMISED = [
        "manual", "flatCheck", "currentTurn", "rounds", "endOfRound", "decrement",
        "endOfNextTurn", "startOfNextTurn", "startOfTargetTurn", "sustained",
    ];

    for (const type of PROMISED) {
        test(`a spell lasting "${type}" can be saved`, () => {
            assert.equal(spellLasting(type).validateSync(), undefined);
        });
    }

    test("a duration the game does not have is refused", () => {
        const { errors } = spellLasting("untilBreakfast").validateSync();
        assert.ok(errors["outcomes.success.effects.0.duration.type"]);
    });

    test("a saved spell lasting until the caster's next turn ends as that turn starts", () => {
        const spell = spellLasting("startOfNextTurn").toObject();
        const cast = resolve("avg", actor(), [target()], spell, { round: 1 });
        const combatants = [cast.updatedActiveActor, ...cast.updatedTargetCharacters];

        assert.deepEqual(startTurn({ combatants, round: 2, actorId: "t1" }).expiring, []);
        const { expiring } = startTurn({ combatants, round: 2, actorId: "a1" });
        assert.deepEqual(expiring.map(e => [e.charId, e.effectName, e.expiresNow]), [["t1", "clumsy", true]]);
    });
});
