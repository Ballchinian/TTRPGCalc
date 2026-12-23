import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { applyEffectsToChar, manageOffGuard } from "../../../../modules/encounter/commit.ts";
import { syncOffGuard } from "../../../../modules/encounter/turn.ts";
import { hero, foe, find, roundEnd } from "./fixtures.js";

describe("off-guard follows the conditions that grant it", () => {
    const offGuard = { slug: "off-guard", value: 1, duration: { type: "manual" } };
    const slugsOf = (char) => char.effects.map(e => e.slug);

    test("it survives while a condition still grants it", () => {
        const char = hero({
            effects: [{ slug: "prone", value: 1, duration: { type: "manual" } }, offGuard],
            offGuardSources: ["prone"],
        });
        assert.ok(slugsOf(find(roundEnd([char, foe()]).combatants, "h1")).includes("off-guard"));
    });

    test("it clears once the last condition granting it has expired", () => {
        const char = hero({
            effects: [{ slug: "prone", value: 1, duration: { type: "endOfRound" } }, offGuard],
            offGuardSources: ["prone"],
        });
        const after = find(roundEnd([char, foe()]).combatants, "h1");
        assert.deepEqual(slugsOf(after), []);
        assert.deepEqual(after.offGuardSources, []);
    });

    test("it stays while one of several sources is left", () => {
        const char = hero({
            effects: [
                { slug: "prone", value: 1, duration: { type: "endOfRound" } },
                { slug: "grabbed", value: 1, duration: { type: "manual" } },
                offGuard,
            ],
            offGuardSources: ["prone", "grabbed"],
        });
        const after = find(roundEnd([char, foe()]).combatants, "h1");
        assert.ok(slugsOf(after).includes("off-guard"));
        assert.deepEqual(after.offGuardSources, ["grabbed"]);
    });

    test("a hand-toggled off-guard is left alone, having no condition behind it", () => {
        const char = hero({ effects: [offGuard], offGuardSources: ["manual"] });
        assert.ok(slugsOf(find(roundEnd([char, foe()]).combatants, "h1")).includes("off-guard"));
    });

    test("off-guard granted by the engine itself lasts as long as its source", () => {
        const context = { actorId: "f1", actorName: "Foe", actorSide: "foes", round: 1, actionName: "Trip" };
        const tripped = applyEffectsToChar(
            hero(), [{ type: "addCondition", condition: "prone", duration: { type: "manual" } }], context,
        );
        const flanked = manageOffGuard(hero(), "manual", "add");
        for (const char of [tripped, flanked]) {
            assert.ok(slugsOf(find(roundEnd([char, foe()]).combatants, "h1")).includes("off-guard"));
        }
    });

    test("syncOffGuard on its own is the same rule, for anything that removes effects", () => {
        const char = hero({ effects: [offGuard], offGuardSources: ["prone"] });
        assert.deepEqual(syncOffGuard(char).effects, []);
    });
});
