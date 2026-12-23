import { test } from "node:test";
import assert from "node:assert/strict";
import { actor, target, strike, resolve, hpOf } from "./fixtures.js";

test("resolveActionHelper: takes the expected damage off the target's health", () => {
    const result = resolve("avg", actor(), [target()], strike());
    assert.equal(hpOf(result), 54, "1d8+4 averages 8.5, times the 0.8 expected multiplier");
});

test("resolveActionHelper: subtracts resistance before the damage lands", () => {
    //0.5 x (8.5 - 3) + 0.15 x (17 - 3) = 4.85
    const resistant = target({ resistances: [{ damageType: "slashing", value: 3 }] });
    assert.equal(hpOf(resolve("avg", actor(), [resistant], strike())), 56);
});

test("resolveActionHelper: adds weakness before the damage lands", () => {
    //0.5 x (8.5 + 5) + 0.15 x (17 + 5) = 10.05
    const weak = target({ weaknesses: [{ damageType: "slashing", value: 5 }] });
    assert.equal(hpOf(resolve("avg", actor(), [weak], strike())), 50);
});

test("resolveActionHelper: a deadly critical is resisted once, not once per die", () => {
    const deadly = strike({ traits: [{ name: "attack" }, { name: "deadly", data: { die: "d10" } }] });
    const resistant = target({ resistances: [{ damageType: "slashing", value: 5 }] });
    //0.5 x (8.5 - 5) + 0.15 x (17 + 5.5 - 5) = 4.375
    assert.equal(hpOf(resolve("avg", actor(), [resistant], deadly)), 56);
});

test("resolveActionHelper: an immune target takes nothing at all", () => {
    const immune = target({ immunities: ["slashing"] });
    assert.equal(hpOf(resolve("avg", actor(), [immune], strike())), 60);
});

test("resolveActionHelper: temporary HP is spent before real HP", () => {
    const shielded = target();
    shielded.stats.tempHP = 4;
    const result = resolve("avg", actor(), [shielded], strike());
    const after = result.updatedTargetCharacters[0].stats;
    assert.equal(after.tempHP, 0, "the pool absorbs what it can");
    assert.equal(after.currentHealth, 58, "only the remaining 2 reaches health");
});

test("resolveActionHelper: temporary HP larger than the hit keeps health untouched", () => {
    const shielded = target();
    shielded.stats.tempHP = 20;
    const after = resolve("avg", actor(), [shielded], strike()).updatedTargetCharacters[0].stats;
    assert.equal(after.tempHP, 14);
    assert.equal(after.currentHealth, 60);
});

test("resolveActionHelper: health floors at zero rather than going negative", () => {
    const dying = target();
    dying.stats.currentHealth = 2;
    assert.equal(hpOf(resolve("avg", actor(), [dying], strike())), 0);
});

test("resolveActionHelper: healing restores health but never past the maximum", () => {
    const heal = strike({
        name: "Heal",
        category: "spell",
        traits: [],
        check: { actorStat: "dc", targetStat: "will", reverseOutcome: true },
        outcomes: {
            criticalSuccess: { text: "", effects: [{ type: "healing", number: { numRolled: 2, diceRolled: 8, modifier: 0 } }] },
            success: { text: "", effects: [{ type: "healing", number: { numRolled: 2, diceRolled: 8, modifier: 0 } }] },
            failure: { text: "", effects: [{ type: "healing", number: { numRolled: 2, diceRolled: 8, modifier: 0 } }] },
            criticalFailure: { text: "", effects: [{ type: "healing", number: { numRolled: 2, diceRolled: 8, modifier: 0 } }] },
        },
    });
    const hurt = target();
    hurt.stats.currentHealth = 10;
    assert.ok(hpOf(resolve("avg", actor(), [hurt], heal)) > 10);

    const nearlyFull = target();
    nearlyFull.stats.currentHealth = 59;
    assert.equal(hpOf(resolve("avg", actor(), [nearlyFull], heal)), 60, "no overheal past the maximum");
});

test("resolveActionHelper: a second attack lands for less, because it is rolled at -5", () => {
    const firstHp = hpOf(resolve("avg", actor(), [target()], strike()));
    const secondHp = hpOf(resolve("avg", actor({ mapAttacks: 1 }), [target()], strike()));
    assert.ok(secondHp > firstHp, "the penalised attack should do less damage");
});

test("resolveActionHelper: several targets are each resolved against their own defences", () => {
    const resistant = target({ id: "t2", sourceID: "src-t2", name: "Kobold", resistances: [{ damageType: "slashing", value: 4 }] });
    const result = resolve("avg", actor(), [target(), resistant], strike());
    assert.equal(result.updatedTargetCharacters[0].stats.currentHealth, 54);
    //0.5 x (8.5 - 4) + 0.15 x (17 - 4) = 4.2
    assert.equal(result.updatedTargetCharacters[1].stats.currentHealth, 56);
    assert.equal(result.exactDamageByTarget.t1.toFixed(4), "6.8000");
    assert.equal(result.exactDamageByTarget.t2.toFixed(4), "4.2000");
});
