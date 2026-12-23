import { test } from "node:test";
import assert from "node:assert/strict";
import { collectStats } from "../../../../modules/resolveActionHelper/statsCollector.js";
import { rollEntry, conditionSource, targetChar, actorChar, frightenedOnTarget } from "./fixtures.js";

//One hypothesis out of a target's counterfactual list, undefined when it was not worth reporting
const cf = (stats, key) => stats.counterfactualImpacts.find(i => i.key === key);

test("collectStats: off-guard is costed against every attack that is not already facing it", () => {
    const stats = collectStats([rollEntry()], "avg", [targetChar()], actorChar()).t1;
    assert.equal(stats.rollOutcome.offGuardBenefit, 2);
    const impact = cf(stats, "offGuard");
    //AC 22 down to 20 is the same two points frightened was worth above
    assert.equal(impact.damageGain, 5);
    assert.equal(impact.hitMultiplier, 1.15);
});

test("collectStats: a target already off-guard has no hypothetical left to offer", () => {
    const alreadyOffGuard = targetChar([{ slug: "off-guard", value: 1, source: conditionSource({ instanceId: "og" }) }]);
    const stats = collectStats([rollEntry()], "avg", [alreadyOffGuard], actorChar()).t1;
    assert.equal(cf(stats, "offGuard"), undefined);
    assert.equal(stats.rollOutcome.offGuardBenefit, 0);
});

test("collectStats: a prone target counts as already off-guard", () => {
    //prone grants off-guard, so costing it again would double-count the same two points
    const proneTarget = targetChar([{ slug: "prone", value: 1, source: conditionSource({ instanceId: "p" }) }]);
    const stats = collectStats([rollEntry()], "avg", [proneTarget], actorChar()).t1;
    assert.equal(cf(stats, "offGuard"), undefined);
});

test("collectStats: an existing circumstance penalty is netted off the off-guard benefit", () => {
    //Circumstance penalties do not stack, so only the part above the existing one is new
    const entry = rollEntry({
        targetDC: { name: "ac", value: 21, breakdown: [{ source: "cover shift", valueChange: -1, type: "circumstance" }] },
    });
    const stats = collectStats([entry], "avg", [targetChar()], actorChar()).t1;
    assert.equal(stats.rollOutcome.offGuardBenefit, 1);
});

test("collectStats: a save is never costed for off-guard, which only touches AC", () => {
    const entry = rollEntry({
        reverseOutcome: true,
        targetDC: { name: "dc", value: 24, breakdown: [] },
        rollModifier: { name: "reflex", value: 9, breakdown: [] },
    });
    const stats = collectStats([entry], "avg", [targetChar()], actorChar()).t1;
    assert.equal(cf(stats, "offGuard"), undefined);
    assert.equal(stats.rollOutcome.offGuardBenefit, 0);
});

test("collectStats: in luck mode off-guard is only reported when it would have changed the roll", () => {
    const chars = [targetChar()];
    //Face 18 totals 32, over AC 22 either way
    const noChange = rollEntry({ diceResult: 18, outcomeKey: "criticalSuccess", resolvedDamage: 24 });
    assert.equal(cf(collectStats([noChange], "luck", chars, actorChar()).t1, "offGuard"), undefined);

    //Face 7 totals 21: short of AC 22, but enough against the off-guard AC of 20
    const wouldChange = rollEntry({ diceResult: 7, outcomeKey: "failure" });
    const impact = cf(collectStats([wouldChange], "luck", chars, actorChar()).t1, "offGuard");
    assert.equal(impact.from, "failure");
    assert.equal(impact.to, "success");
    assert.ok(impact.damageGain > 0, "the hit it would have been is rolled out");
});

test("collectStats: a save is costed for the debuffs that would have worsened it", () => {
    //frightened penalises checks, so on a save it comes off the target's roll rather than its AC
    const entry = rollEntry({
        reverseOutcome: true,
        targetDC: { name: "dc", value: 24, breakdown: [] },
        rollModifier: { name: "reflex", value: 9, breakdown: [] },
    });
    const stats = collectStats([entry], "avg", [targetChar()], actorChar()).t1;
    assert.ok(cf(stats, "frightened1").damageGain > 0, "a worse save is more damage, not less");
    assert.ok(cf(stats, "frightened3").damageGain > cf(stats, "frightened1").damageGain);
});

test("collectStats: a hypothesis the target is halfway to is only costed for the rest of it", () => {
    //frightened 2 is already folded into the AC, so frightened 1 has nothing left to add and
    //frightened 3 is worth the one point above it, not three
    const { entry, chars } = frightenedOnTarget();
    const stats = collectStats([entry], "avg", chars, actorChar()).t1;
    assert.equal(cf(stats, "frightened1"), undefined);
    assert.ok(cf(stats, "frightened3").damageGain > 0);
    assert.ok(cf(stats, "frightened3").damageGain < cf(stats, "offGuard").damageGain, "one point is worth less than two");
});

test("collectStats: a save one degree better is costed as damage removed, in luck mode only", () => {
    const entry = rollEntry({
        reverseOutcome: true,
        targetDC: { name: "dc", value: 24, breakdown: [] },
        rollModifier: { name: "reflex", value: 9, breakdown: [] },
        diceResult: 8, outcomeKey: "failure", resolvedDamage: 21,
    });
    const chars = [targetChar()];
    const impact = cf(collectStats([entry], "luck", chars, actorChar()).t1, "targetSavedBetter");
    assert.equal(impact.to, "success");
    //A basic save success halves what landed, so the hypothesis removes damage rather than adding it
    assert.equal(impact.damageGain, -10);
    //An averaged action has no single outcome to move, so nothing is claimed for it
    assert.equal(cf(collectStats([entry], "avg", chars, actorChar()).t1, "targetSavedBetter"), undefined);
});
