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
