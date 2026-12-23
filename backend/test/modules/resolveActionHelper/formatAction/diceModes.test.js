import { test } from "node:test";
import assert from "node:assert/strict";
import successTable from "../../../../utility/successTable.js";
import { exactAvgOfDice } from "../../../../utility/diceUtils.js";
import { actor, target, damageEffect, weapon, saveSpell, first } from "./fixtures.js";

test("formatAction: avg mode reports the outcome odds and an expected multiplier", () => {
    const entry = first("avg", actor(), [target()], weapon());
    //DC 22 against +14 needs an 8, so faces 8-17 hit and 18-20 beat it by 10
    assert.equal(entry.chanceOfOutcome.success, 10 / 20);
    assert.equal(entry.chanceOfOutcome.criticalSuccess, 3 / 20);
    assert.equal(entry.chanceOfOutcome.failure, 6 / 20);
    assert.equal(entry.chanceOfOutcome.criticalFailure, 1 / 20, "the natural 1 steps down out of failure");
    assert.equal(entry.totalAvgMultiplier, entry.chanceOfOutcome.success + entry.chanceOfOutcome.criticalSuccess * 2);
    assert.equal(entry.diceResult, undefined, "avg mode rolls nothing");
});

test("formatAction: avg mode weighs each outcome's own damage by how likely it is", () => {
    /*
        A weapon whose degrees are the same dice at 1x and 2x still comes back to the expected
        multiplier, which is all the older baseline-times-multiplier reading ever needed to be right
        about. Each effect now names the degree it belongs to and carries that degree's chance.
    */
    const entry = first("avg", actor(), [target()], weapon());
    const dmg = entry.effects.filter(e => e.type === "damage");
    const weighted = dmg.reduce((sum, e) => sum + e.avgMultiplier, 0);
    assert.ok(Math.abs(weighted - entry.totalAvgMultiplier) < 1e-9, "the weights come back to the expected multiplier");
    const onHit = dmg.find(e => e._outcomeKey === "success");
    assert.equal(onHit.multiplier, 1);
    assert.equal(onHit.avgMultiplier, entry.chanceOfOutcome.success);
    const onCrit = dmg.find(e => e._outcomeKey === "criticalSuccess");
    assert.equal(onCrit.avgMultiplier, entry.chanceOfOutcome.criticalSuccess * 2);
});

test("formatAction: avg mode counts a die only a critical rolls", () => {
    //deadly's die lives on criticalSuccess alone, and the baseline-outcome reading never saw it
    const plain = weapon({ name: "Sword" });
    const pick = weapon({ name: "Pick", traits: [{ name: "attack" }, { name: "deadly", data: { die: "d10" } }] });
    const expected = (action) => first("avg", actor(), [target()], action).effects
        .filter(e => e.type === "damage")
        .reduce((sum, e) => sum + exactAvgOfDice(e.number, e.avgMultiplier), 0);
    const crit = first("avg", actor(), [target()], pick).chanceOfOutcome.criticalSuccess;
    //The deadly die is 1d10 on a critical and nothing anywhere else
    assert.ok(Math.abs((expected(pick) - expected(plain)) - crit * 5.5) < 1e-9);
});

test("formatAction: avg mode takes conditions from the most likely outcome, not the baseline", () => {
    /*
        A 5% chance of success should not apply its conditions every time. Damage still scales off
        the baseline, so the two halves of the effects list come from different outcomes.
    */
    const module = weapon({
        outcomes: {
            criticalSuccess: { text: "", effects: [damageEffect(1, 8, 2)] },
            success: { text: "", effects: [damageEffect(1, 8, 1), { type: "addCondition", condition: "frightened", adjustBy: 1 }] },
            failure: { text: "", effects: [{ type: "addCondition", condition: "clumsy", adjustBy: 2 }] },
            criticalFailure: { text: "", effects: [] },
        },
    });
    //AC 29 against +14 puts 9 of the 20 faces in the failure band, more than any other outcome
    const tough = target();
    tough.stats.attributes.ac = 29;
    const entry = first("avg", actor(), [tough], module);
    assert.equal(entry.mostLikelyKey, "failure");
    const conditions = entry.effects.filter(e => e.type === "addCondition").map(e => e.condition);
    assert.deepEqual(conditions, ["clumsy"], "the success condition must not apply");
    assert.ok(entry.effects.some(e => e.type === "damage"), "damage still comes from the baseline outcome");
});

test("formatAction: luck mode rolls a die and reads its outcome off the same table as everything else", () => {
    const realRandom = Math.random;
    try {
        //0.7 * 20 = 14, floored and shifted to a face of 15
        Math.random = () => 0.7;
        const entry = first("luck", actor(), [target()], weapon());
        assert.equal(entry.diceResult, 15);
        assert.equal(entry.outcomeKey, successTable(22, 14, 15));
        assert.equal(entry.outcomeKey, "success");
        //The applied effects are that outcome's, with the multiplier resolved
        assert.equal(entry.effects.find(e => e.type === "damage").multiplier, 1);
    } finally {
        Math.random = realRandom;
    }
});

test("formatAction: luck mode still reports the expected damage, so a roll can be read against it", () => {
    const realRandom = Math.random;
    try {
        Math.random = () => 0.95;
        const entry = first("luck", actor(), [target()], weapon());
        assert.equal(entry.diceResult, 20);
        assert.equal(entry.outcomeKey, "criticalSuccess");
        /*
            1d8+4 averages 8.5, times the expected multiplier of the roll, rounded once at the end.
            Flooring the dice before the multiplier would come back a point light.
        */
        assert.equal(entry.avgDamage, Math.round(8.5 * entry.totalAvgMultiplier));
    } finally {
        Math.random = realRandom;
    }
});

test("formatAction: luck mode always rolls inside 1 to 20", () => {
    for (let i = 0; i < 300; i++) {
        const { diceResult } = first("luck", actor(), [target()], weapon());
        assert.ok(diceResult >= 1 && diceResult <= 20, `rolled ${diceResult}`);
    }
});

test("formatAction: choose mode precomputes the damage of every outcome", () => {
    const entry = first("choose", actor(), [target()], saveSpell());
    assert.equal(entry.isChooseMode, true);
    assert.deepEqual(entry.effects, [], "nothing is applied until an outcome is picked");
    const value = key => entry.resolvedOutcomes[key].find(e => e.type === "damage").resolvedValue;
    //6d6 averages 21, and a basic save reads from the target's point of view
    assert.equal(value("failure"), 21);
    assert.equal(value("success"), 10, "half, floored");
    assert.equal(value("criticalFailure"), 42);
    assert.equal(value("criticalSuccess"), 0);
});

test("formatAction: choose mode leaves persistent damage at zero, since the condition carries it", () => {
    const persistentSpell = saveSpell({
        outcomes: {
            ...saveSpell().outcomes,
            failure: { text: "", effects: [{ type: "damage", damageType: "fire", category: "persistent", number: { numRolled: 2, diceRolled: 6, modifier: 0 } }] },
        },
    });
    const entry = first("choose", actor(), [target()], persistentSpell);
    assert.equal(entry.resolvedOutcomes.failure[0].resolvedValue, 0);
});

test("formatAction: every mode reports the full outcome table for the log", () => {
    ["avg", "luck", "choose"].forEach(mode => {
        const entry = first(mode, actor(), [target()], weapon());
        assert.deepEqual(
            Object.keys(entry.outcomeEffects).sort(),
            ["criticalFailure", "criticalSuccess", "failure", "success"],
            `${mode} mode dropped an outcome`,
        );
        assert.ok(entry.chanceOfOutcome, `${mode} mode reported no odds`);
    });
});
