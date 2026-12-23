import { test } from "node:test";
import assert from "node:assert/strict";
import { featureActions } from "../../../modules/classFeatures/featureActions/featureActions.ts";
import { actionModules } from "../../../modules/actions/actionModules/actionModules.ts";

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

test("Feint: a landed feint leaves the target off-guard to the feinter alone", () => {
    const feint = featureActions.Feint;
    for (const outcome of ["success", "criticalSuccess"]) {
        const offGuard = conditionsOn(feint, outcome).find(e => e.condition === "off-guard");
        assert.equal(offGuard?.target, "targetCharacters", `${outcome} should land on the target`);
        assert.equal(offGuard.against, "opponent", `${outcome} off-guard must not face the whole room`);
    }
    //A plain success buys one melee attack; a critical success runs to the end of the next turn
    assert.equal(conditionsOn(feint, "success")[0].consumedByIncomingStrike, true);
    assert.equal(conditionsOn(feint, "criticalSuccess")[0].consumedByIncomingStrike, undefined);
});

test("Feint: a critical failure turns the off-guard on the feinter", () => {
    const offGuard = conditionsOn(featureActions.Feint, "criticalFailure").find(e => e.condition === "off-guard");
    assert.equal(offGuard?.target, "activeActor");
    assert.equal(offGuard.against, "opponent", "and only towards the creature that saw through it");
});

test("Create a Diversion: a working diversion hides the diverter, not the observer", () => {
    for (const outcome of ["success", "criticalSuccess"]) {
        const hidden = conditionsOn(featureActions["Create a Diversion"], outcome).find(e => e.condition === "hidden");
        assert.equal(hidden?.target, "activeActor", `${outcome} should hide the actor`);
    }
    assert.deepEqual(conditionsOn(featureActions["Create a Diversion"], "failure"), []);
});

test("Create a Diversion: the hidden faces the diverted creature and ends on the next action", () => {
    for (const outcome of ["success", "criticalSuccess"]) {
        const hidden = conditionsOn(featureActions["Create a Diversion"], outcome).find(e => e.condition === "hidden");
        assert.equal(hidden.against, "opponent", `${outcome} must not hide the actor from the whole room`);
        assert.equal(hidden.endsOnObviousAction, true);
        //The outer bound: PF2e ends it at the end of the diverter's turn whatever they do
        assert.deepEqual(hidden.duration, { type: "currentTurn" });
    }
});

test("Bon Mot: the penalty is the condition's value, -2 or -3 on a critical success", () => {
    const bonMot = featureActions["Bon Mot"];
    assert.equal(conditionsOn(bonMot, "success")[0].adjustBy, 2);
    assert.equal(conditionsOn(bonMot, "criticalSuccess")[0].adjustBy, 3);
    //A critical failure quips at the quipper
    const rebound = conditionsOn(bonMot, "criticalFailure")[0];
    assert.equal(rebound.condition, "bon-mot");
    assert.equal(rebound.target, "activeActor");
    assert.equal(rebound.adjustBy, 2);
});

test("Bon Mot: the penalty runs out on PF2e's minute rather than waiting to be taken off", () => {
    const bonMot = featureActions["Bon Mot"];
    for (const outcome of ["success", "criticalSuccess", "criticalFailure"]) {
        assert.deepEqual(conditionsOn(bonMot, outcome)[0].duration, { type: "rounds", remaining: 10 },
            `${outcome} should run for ten six-second rounds`);
    }
});

test("Retort: a success ends the quip on the retorter, a failure spends the action and no more", () => {
    const retort = actionModules.Retort;
    assert.equal(retort.check.actorStat, "diplomacy");
    //The DC is the quipper's Will, so the action is aimed at them while the condition it clears is not
    assert.equal(retort.check.targetStat, "will");
    for (const outcome of ["success", "criticalSuccess"]) {
        const removed = effectsOn(retort, outcome).find(e => e.type === "removeCondition");
        assert.equal(removed?.condition, "bon-mot", `${outcome} should clear the penalty`);
        assert.equal(removed.target, "activeActor");
    }
    assert.deepEqual(effectsOn(retort, "failure"), []);
    assert.deepEqual(effectsOn(retort, "criticalFailure"), []);
});

test("Demoralize: carries the traits PF2e gives it, so an interaction can match on them", () => {
    //The frightened it applies is blocked by immunity off the condition; nothing else could see the action
    const names = actionModules.Demoralize.traits.map(t => t.name).sort();
    assert.deepEqual(names, ["auditory", "concentrate", "emotion", "fear", "mental"]);
});
