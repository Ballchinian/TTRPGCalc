import { test } from "node:test";
import assert from "node:assert/strict";
import { actor, target, strike, resolve, hpOf } from "./fixtures.js";

const persistentStrike = () => strike({
    name: "Acid Splash",
    category: "spell",
    outcomes: {
        criticalSuccess: { text: "", effects: [] },
        success: { text: "", effects: [{ type: "damage", category: "persistent", damageType: "fire", number: { numRolled: 1, diceRolled: 6, modifier: 0 }, recoveryDC: 15 }] },
        failure: { text: "", effects: [] },
        criticalFailure: { text: "", effects: [] },
    },
});

test("resolveActionHelper: persistent damage becomes a condition and costs no health now", () => {
    const result = resolve("avg", actor(), [target()], persistentStrike());
    assert.equal(hpOf(result), 60, "it lands at the end of the round, not on application");
    const persistent = result.updatedTargetCharacters[0].effects.find(e => e.slug === "persistent fire");
    assert.ok(persistent);
    assert.equal(persistent.value, 3, "1d6 averages 3");
    assert.equal(persistent.damageType, "fire");
    assert.deepEqual(persistent.duration, { type: "flatCheck", dc: 15 });
});

test("resolveActionHelper: persistent damage of one type does not stack, the larger stays", () => {
    const burning = target({ effects: [{ slug: "persistent fire", value: 8, damageType: "fire", duration: { type: "flatCheck", dc: 15 } }] });
    const result = resolve("avg", actor(), [burning], persistentStrike());
    const persistent = result.updatedTargetCharacters[0].effects.filter(e => e.slug === "persistent fire");
    assert.equal(persistent.length, 1, "one entry, not two");
    assert.equal(persistent[0].value, 8, "the existing 8 beats the new 3");
});

test("resolveActionHelper: a target immune to the damage type takes no persistent condition", () => {
    const immune = target({ immunities: ["fire"] });
    const result = resolve("avg", actor(), [immune], persistentStrike());
    assert.ok(!result.updatedTargetCharacters[0].effects.some(e => e.slug === "persistent fire"));
});

test("resolveActionHelper: persistent damage carries the provenance of the action that caused it", () => {
    const result = resolve("avg", actor(), [target()], persistentStrike(), { round: 2, actionName: "Flaming Strike" });
    const { source } = result.updatedTargetCharacters[0].effects.find(e => e.slug === "persistent fire");
    assert.equal(source.appliedBy.name, "Valeros");
    assert.equal(source.appliedRound, 2);
});

const OUTCOMES = ["criticalSuccess", "success", "failure", "criticalFailure"];
const burningOn = result => result.updatedTargetCharacters[0].effects.find(e => e.slug === "persistent fire");
const burn = numRolled => ({ text: "", effects: [
    { type: "damage", category: "persistent", damageType: "fire", number: { numRolled, diceRolled: 6, modifier: 0 } },
]});

test("resolveActionHelper: on average, only the likeliest outcome sets a target alight", () => {
    const burnsOn = keys => ({
        ...persistentStrike(),
        outcomes: Object.fromEntries(OUTCOMES.map(key => [key, keys.includes(key) ? burn(1) : { text: "", effects: [] }])),
    });
    //A spell attack of +14 against AC 22 hits on 50% and criticals on 15%
    assert.equal(burningOn(resolve("avg", actor(), [target()], burnsOn(["criticalSuccess"]))), undefined);
    assert.equal(burningOn(resolve("avg", actor(), [target()], burnsOn(["criticalSuccess", "success"]))).value, 3);
});

test("resolveActionHelper: a basic save that likely succeeds halves the persistent damage", () => {
    //Fortitude +15 against DC 24 succeeds on a 9 to 18, and 2d6 averages 7, halved to 3 rounded down
    const spell = strike({
        category: "spell", traits: [], check: { actorStat: "dc", targetStat: "fortitude" },
        outcomes: Object.fromEntries(OUTCOMES.map(key => [key, burn(2)])),
    });
    const hardy = target({ stats: { ...target().stats, saves: { fortitude: 15, reflex: 9, will: 13 } } });
    assert.equal(burningOn(resolve("avg", actor(), [hardy], spell)).value, 3);
});
