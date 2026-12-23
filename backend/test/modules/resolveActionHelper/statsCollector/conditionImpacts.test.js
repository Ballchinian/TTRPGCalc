import { test } from "node:test";
import assert from "node:assert/strict";
import { collectStats } from "../../../../modules/resolveActionHelper/statsCollector.js";
import { rollEntry, conditionSource, targetChar, actorChar, frightenedOnTarget } from "./fixtures.js";

test("collectStats: no conditions in the breakdown means nothing to attribute", () => {
    const stats = collectStats([rollEntry()], "avg", [targetChar()], actorChar());
    assert.deepEqual(stats.t1.conditionImpacts, []);
    assert.deepEqual(stats.t1.perConditionImpacts, []);
});

test("collectStats: a condition on the target is measured against the roll without it", () => {
    const { entry, chars } = frightenedOnTarget();
    const [impact] = collectStats([entry], "avg", chars, actorChar()).t1.conditionImpacts;
    /*
        AC 22 becomes 20, so against +14 the expected multiplier rises from 0.8 to 1.0. Applied to
        6d6 (average 21) that is floor(21 * 0.2) = 4 extra damage, and the hit rate goes from 65% to
        75%, a factor of 1.15.
    */
    assert.equal(impact.damageGain, 4);
    assert.equal(impact.hitMultiplier, 1.15);
    assert.deepEqual(impact.targetConditions, ["frightened 2"], "the level is part of the name");
    assert.deepEqual(impact.actorConditions, []);
    assert.equal(impact.targetName, "Goblin");
    assert.equal(impact.actorName, "Ezren");
});

test("collectStats: a level 1 condition is named without a number", () => {
    const entry = rollEntry({
        targetDC: { name: "ac", value: 21, breakdown: [{ source: "clumsy", valueChange: -1, type: "status" }] },
    });
    const chars = [targetChar([{ slug: "clumsy", value: 1, duration: { type: "decrement" }, source: conditionSource() }])];
    const [impact] = collectStats([entry], "avg", chars, actorChar()).t1.conditionImpacts;
    assert.deepEqual(impact.targetConditions, ["clumsy"]);
});

test("collectStats: a condition that shifts nothing produces no impact row", () => {
    //A breakdown entry that nets to zero leaves the odds untouched, so there is nothing to report
    const entry = rollEntry({
        targetDC: { name: "ac", value: 22, breakdown: [{ source: "frightened", valueChange: 0, type: "status" }] },
    });
    const chars = [targetChar([{ slug: "frightened", value: 0, source: conditionSource() }])];
    assert.deepEqual(collectStats([entry], "avg", chars, actorChar()).t1.conditionImpacts, []);
});

test("collectStats: a bonus on the actor is credited as raising the odds", () => {
    //inspired-courage adds to the roll rather than subtracting from the DC
    const entry = rollEntry({
        rollModifier: { name: "strHit", value: 15, breakdown: [{ source: "inspired-courage", valueChange: 1, type: "status" }] },
    });
    const chars = [targetChar()];
    const actor = actorChar([{ slug: "inspired-courage", value: 1, source: conditionSource({ instanceId: "ic-1" }) }]);
    const [impact] = collectStats([entry], "avg", chars, actor).t1.conditionImpacts;
    assert.deepEqual(impact.actorConditions, ["inspired-courage"]);
    assert.equal(impact.actorArrow, "↑", "a bonus to the roller points up");
    assert.ok(impact.damageGain > 0);
});

test("collectStats: each condition is isolated and stamped with its provenance", () => {
    const { entry, chars } = frightenedOnTarget();
    const [row] = collectStats([entry], "avg", chars, actorChar()).t1.perConditionImpacts;
    assert.equal(row.conditionName, "frightened");
    assert.equal(row.instanceId, "frightened-abc");
    assert.deepEqual(row.appliedBy, { id: "a1", name: "Ezren", side: "hero" });
    assert.equal(row.appliedRound, 2);
    assert.equal(row.appliedByAction, "Fear");
    assert.equal(row.onName, "Goblin", "which combatant was carrying the condition");
    /*
        Measured as the damage with the condition less the damage without it (21 - 16 = 5), where
        the round-level figure above scales the dice by the difference in multiplier
        (floor(21 * 0.2) = 4). The two round differently on purpose: this one is resistance-aware
        and so has to compute each side in full.
    */
    assert.equal(row.damageGain, 5);
});

test("collectStats: two conditions on one roll are attributed separately", () => {
    const entry = rollEntry({
        targetDC: {
            name: "ac",
            value: 19,
            breakdown: [
                { source: "frightened", valueChange: -2, type: "status" },
                { source: "off-guard", valueChange: -1, type: "circumstance" },
            ],
        },
    });
    const chars = [targetChar([
        { slug: "frightened", value: 2, source: conditionSource() },
        { slug: "off-guard", value: 1, source: conditionSource({ instanceId: "og-1", appliedByAction: "Trip" }) },
    ])];
    const rows = collectStats([entry], "avg", chars, actorChar()).t1.perConditionImpacts;
    assert.equal(rows.length, 2);
    assert.deepEqual(rows.map(r => r.conditionName).sort(), ["frightened", "off-guard"]);
    //Each is measured on its own, so neither absorbs the other's share
    rows.forEach(r => assert.ok(r.damageGain > 0, `${r.conditionName} was credited nothing`));
    assert.deepEqual(rows.map(r => r.instanceId).sort(), ["frightened-abc", "og-1"]);
});

test("collectStats: the same condition on both sides of a roll stays two separate applications", () => {
    //The actor and the target are both frightened; one helps the roll, the other hinders it
    const entry = rollEntry({
        targetDC: { name: "ac", value: 20, breakdown: [{ source: "frightened", valueChange: -2, type: "status" }] },
        rollModifier: { name: "strHit", value: 13, breakdown: [{ source: "frightened", valueChange: -1, type: "status" }] },
    });
    const chars = [targetChar([{ slug: "frightened", value: 2, source: conditionSource({ instanceId: "on-target" }) }])];
    const actor = actorChar([{ slug: "frightened", value: 1, source: conditionSource({ instanceId: "on-actor" }) }]);
    const rows = collectStats([entry], "avg", chars, actor).t1.perConditionImpacts;
    assert.equal(rows.length, 2);
    assert.deepEqual(rows.map(r => r.instanceId).sort(), ["on-actor", "on-target"]);
    //The one on the actor cost damage, the one on the target added it
    assert.ok(rows.find(r => r.instanceId === "on-target").damageGain > 0);
    assert.ok(rows.find(r => r.instanceId === "on-actor").damageGain < 0);
});

test("collectStats: a condition applied by hand still gets a row, with no applier recorded", () => {
    const { entry } = frightenedOnTarget();
    const chars = [targetChar([{ slug: "frightened", value: 2, source: { instanceId: "manual-1", appliedBy: null, appliedRound: null, appliedByAction: null } }])];
    const [row] = collectStats([entry], "avg", chars, actorChar()).t1.perConditionImpacts;
    assert.equal(row.instanceId, "manual-1");
    assert.equal(row.appliedBy, null);
    assert.ok(row.damageGain > 0);
});

test("collectStats: a condition on a target immune to the damage is credited nothing", () => {
    //Shifting the odds is worth nothing when every point of the damage is zeroed anyway
    const { entry } = frightenedOnTarget();
    const immune = targetChar(
        [{ slug: "frightened", value: 2, source: conditionSource() }],
        { immunities: ["fire"] },
    );
    assert.deepEqual(collectStats([entry], "avg", [immune], actorChar()).t1.perConditionImpacts, []);
});

test("collectStats: resistance is applied to both sides of the counterfactual", () => {
    const { entry } = frightenedOnTarget();
    const resistant = targetChar(
        [{ slug: "frightened", value: 2, source: conditionSource() }],
        { resistances: [{ damageType: "fire", value: 5 }] },
    );
    const [row] = collectStats([entry], "avg", [resistant], actorChar()).t1.perConditionImpacts;
    //21 less 5 resistance against 16 less 5 resistance, so the gain survives at 5
    assert.equal(row.damageGain, 5);
});

test("collectStats: a condition that turns a miss into a hit is credited the whole hit", () => {
    /*
        Face 6 against +14 totals 20. That meets the debuffed AC of 20 but not the true AC of 22,
        so without frightened this roll was a miss and every point of the damage is owed to it.
    */
    const entry = rollEntry({
        targetDC: { name: "ac", value: 20, breakdown: [{ source: "frightened", valueChange: -2, type: "status" }] },
        diceResult: 6,
        outcomeKey: "success",
        resolvedDamage: 24,
    });
    const chars = [targetChar([{ slug: "frightened", value: 2, source: conditionSource() }])];
    const stats = collectStats([entry], "luck", chars, actorChar()).t1;
    assert.equal(stats.conditionImpacts[0].from, "failure");
    assert.equal(stats.conditionImpacts[0].to, "success");
    assert.equal(stats.conditionImpacts[0].damageGain, 24);
    assert.equal(stats.perConditionImpacts[0].damageGain, 24);
});

test("collectStats: a condition that turns a hit into a critical is credited half the damage", () => {
    //Face 16 totals 30: ten over the debuffed AC of 20, but only eight over the true AC of 22
    const entry = rollEntry({
        targetDC: { name: "ac", value: 20, breakdown: [{ source: "frightened", valueChange: -2, type: "status" }] },
        diceResult: 16,
        outcomeKey: "criticalSuccess",
        resolvedDamage: 24,
    });
    const chars = [targetChar([{ slug: "frightened", value: 2, source: conditionSource() }])];
    const [impact] = collectStats([entry], "luck", chars, actorChar()).t1.conditionImpacts;
    assert.equal(impact.from, "success");
    assert.equal(impact.to, "criticalSuccess");
    assert.equal(impact.damageGain, 12, "the doubling is what the condition bought, not the whole 24");
});

test("collectStats: a condition that did not change this particular roll is credited nothing", () => {
    //Face 18 totals 32, comfortably over either AC, so the debuff made no difference here
    const entry = rollEntry({
        targetDC: { name: "ac", value: 20, breakdown: [{ source: "frightened", valueChange: -2, type: "status" }] },
        diceResult: 18,
        outcomeKey: "criticalSuccess",
        resolvedDamage: 24,
    });
    const chars = [targetChar([{ slug: "frightened", value: 2, source: conditionSource() }])];
    const stats = collectStats([entry], "luck", chars, actorChar()).t1;
    assert.deepEqual(stats.conditionImpacts, []);
    assert.deepEqual(stats.perConditionImpacts, []);
});

test("collectStats: on a save the roller is the target, so a lower save is worth damage", () => {
    /*
        The target rolls Reflex against the caster's DC. Frightened on the target lowers that roll,
        which raises the damage, and the save multiplier table (critical failure = double) is the
        one that has to be used to price it.
    */
    const entry = rollEntry({
        reverseOutcome: true,
        targetDC: { name: "dc", value: 24, breakdown: [] },
        rollModifier: { name: "reflex", value: 7, breakdown: [{ source: "frightened", valueChange: -2, type: "status" }] },
    });
    const chars = [targetChar([{ slug: "frightened", value: 2, source: conditionSource() }])];
    const [impact] = collectStats([entry], "avg", chars, actorChar()).t1.conditionImpacts;
    assert.ok(impact.damageGain > 0, "a worse save means more damage, not less");
    assert.deepEqual(impact.targetConditions, ["frightened 2"]);
    //The hit rate for a save is the target failing it
    assert.ok(impact.hitMultiplier > 1);
});
