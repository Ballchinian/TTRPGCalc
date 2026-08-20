import { test } from "node:test";
import assert from "node:assert/strict";
import { featureActions } from "../../../modules/classFeatures/featureActions/featureActions.js";

/*
    The class/style actions, checked as data rather than through the resolver: an action cost, a
    condition value or a missing effects array is wrong in the same way whichever mode resolves it.
    Effects are read per outcome, so each assertion names the outcome it belongs to.
*/

//The effects the named outcome applies, or [] when the outcome exists but does nothing
const effectsOn = (action, outcome) => action.outcomes?.[outcome]?.effects ?? [];
const conditionsOn = (action, outcome) => effectsOn(action, outcome).filter(e => e.type === "addCondition");

test("Tempest Surge: two actions and a basic save, so the log labels it as one", () => {
    const surge = featureActions["Tempest Surge"];
    assert.equal(surge.actionCost, 2);
    assert.equal(surge.basicSave, true);
});

test("Tempest Surge: any failed save is clumsy 2, not a value that scales with the degree", () => {
    const surge = featureActions["Tempest Surge"];
    for (const outcome of ["failure", "criticalFailure"]) {
        const clumsy = conditionsOn(surge, outcome).find(e => e.condition === "clumsy");
        assert.equal(clumsy?.adjustBy, 2, `${outcome} should apply clumsy 2`);
    }
    assert.deepEqual(conditionsOn(surge, "success"), [], "a successful save escapes the clumsy");
});

test("Tempest Surge: a failed save also takes 1 persistent electricity, undoubled on a critical", () => {
    const surge = featureActions["Tempest Surge"];
    for (const outcome of ["failure", "criticalFailure"]) {
        const persistent = effectsOn(surge, outcome).find(e => e.category === "persistent");
        assert.ok(persistent, `${outcome} should apply persistent damage`);
        assert.equal(persistent.damageType, "electricity");
        assert.equal(persistent.number.modifier, 1);
        //The initial damage doubles on a critical failure; the persistent point does not
        assert.equal(persistent.multiplier, 1, `${outcome} persistent damage must not scale`);
    }
});

test("Dirty Trick: both degrees of success leave the target clumsy 1", () => {
    const trick = featureActions["Dirty Trick"];
    for (const outcome of ["criticalSuccess", "success"]) {
        const clumsy = conditionsOn(trick, outcome).find(e => e.condition === "clumsy");
        assert.equal(clumsy?.adjustBy, 1, `${outcome} should apply clumsy 1`);
        assert.equal(clumsy.target, "targetCharacters");
    }
    //Only the ending differs: an Interact action clears the critical, a round clears the plain success
    assert.equal(conditionsOn(trick, "criticalSuccess")[0].duration.type, "manual");
    assert.deepEqual(conditionsOn(trick, "success")[0].duration, { type: "rounds", remaining: 1 });
});

test("Dirty Trick: a critical failure puts the trickster on the floor, not the target", () => {
    const prone = conditionsOn(featureActions["Dirty Trick"], "criticalFailure").find(e => e.condition === "prone");
    assert.equal(prone?.target, "activeActor");
});
