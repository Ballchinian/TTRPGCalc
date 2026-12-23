import { test } from "node:test";
import assert from "node:assert/strict";
import { actor, target, strike, resolve, hpOf } from "./fixtures.js";

test("resolveActionHelper: reports the uncapped damage separately from the health lost", () => {
    const dying = target();
    dying.stats.currentHealth = 2;
    const result = resolve("avg", actor(), [dying], strike());
    //0.5 x 8.5 + 0.15 x 17 = 6.8
    assert.equal(result.exactDamageByTarget.t1.toFixed(4), "6.8000", "the full amount, not the 2 that fitted");
    assert.equal(hpOf(result), 0);
});

test("resolveActionHelper: leaves the characters it was given untouched", () => {
    const original = target();
    resolve("avg", actor(), [original], strike());
    assert.equal(original.stats.currentHealth, 60);
    assert.deepEqual(original.effects, []);
});

test("resolveActionHelper: returns a log and each target's outcome by default", () => {
    const result = resolve("avg", actor(), [target()], strike());
    assert.ok(result.log, "the combat log");
    assert.equal(result.actionStats.t1.rollOutcome.avgOutcomeKey, "success", "and the likeliest outcome, keyed by target");
    assert.equal(result.pendingOutcomes, null, "nothing to pick in avg mode");
});

test("resolveActionHelper: lite mode skips the log and outcomes but still resolves the fight", () => {
    const result = resolve("avg", actor(), [target()], strike(), { lite: true });
    assert.equal(result.log, null);
    assert.equal(result.actionStats, null);
    assert.equal(hpOf(result), 54, "the health change still happened");
});

test("resolveActionHelper: an automatic action reports each target's own damage", () => {
    const blast = { name: "Blast", type: "automatic", targetType: "aoe", effects: [{ type: "damage", damageType: "fire", number: { numRolled: 2, diceRolled: 6, modifier: 0 } }] };
    const resistant = target({ id: "t2", sourceID: "src-t2", name: "Kobold", resistances: [{ damageType: "fire", value: 4 }] });
    const together = resolve("avg", actor(), [target(), resistant], blast);

    //2d6 averages 7, less 4 for the resistance
    assert.deepEqual(together.exactDamageByTarget, { t1: 7, t2: 3 });
    const alone = [target(), resistant].flatMap(foe => resolve("avg", actor(), [foe], blast).log.lines);
    assert.deepEqual(together.log.lines, alone);
});
