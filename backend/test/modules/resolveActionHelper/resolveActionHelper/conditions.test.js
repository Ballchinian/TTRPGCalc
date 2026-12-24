import { test } from "node:test";
import assert from "node:assert/strict";
import { actor, target, strike, resolve, hpOf } from "./fixtures.js";

test("resolveActionHelper: applies the condition of the outcome it resolved", () => {
    const result = resolve("avg", actor(), [target()], "Trip");
    const prone = result.updatedTargetCharacters[0].effects.find(e => e.slug === "prone");
    assert.ok(prone, "the target should be prone");
    assert.equal(prone.value, 1);
});

test("resolveActionHelper: stamps who applied a condition, in which round, with which action", () => {
    const result = resolve("avg", actor(), [target()], "Trip", { round: 3, actionName: "Trip" });
    const { source } = result.updatedTargetCharacters[0].effects.find(e => e.slug === "prone");
    assert.deepEqual(source.appliedBy, { id: "a1", name: "Valeros", side: "hero" });
    assert.equal(source.appliedRound, 3);
    assert.equal(source.appliedByAction, "Trip");
    assert.ok(source.instanceId, "and a stable id to attribute damage against");
});

test("resolveActionHelper: a condition aimed at the actor lands on the actor", () => {
    const proneActor = actor({ effects: [{ slug: "prone", value: 1, duration: { type: "manual" } }] });
    const result = resolve("avg", proneActor, [], "Stand");
    assert.ok(!result.updatedActiveActor.effects.some(e => e.slug === "prone"), "Stand clears prone");
});

test("resolveActionHelper: a target immune to the condition's trait does not gain it", () => {
    const fearless = target({ immunities: ["fear"] });
    const scare = strike({
        name: "Fear",
        category: "spell",
        traits: [],
        check: { actorStat: "dc", targetStat: "will", reverseOutcome: true },
        outcomes: {
            criticalSuccess: { text: "", effects: [] },
            success: { text: "", effects: [{ type: "addCondition", condition: "frightened", adjustBy: 1 }] },
            failure: { text: "", effects: [{ type: "addCondition", condition: "frightened", adjustBy: 2 }] },
            criticalFailure: { text: "", effects: [{ type: "addCondition", condition: "frightened", adjustBy: 3 }] },
        },
    });
    const result = resolve("avg", actor(), [fearless], scare);
    assert.ok(!result.updatedTargetCharacters[0].effects.some(e => e.slug === "frightened"));
});

test("resolveActionHelper: a frightened target takes more from the same attack", () => {
    const scared = target({ effects: [{ slug: "frightened", value: 2, duration: { type: "decrement" } }] });
    assert.ok(hpOf(resolve("avg", actor(), [scared], strike())) < hpOf(resolve("avg", actor(), [target()], strike())));
});

test("resolveActionHelper: a frightened actor lands less with the same attack", () => {
    const scared = actor({ effects: [{ slug: "frightened", value: 2, duration: { type: "decrement" } }] });
    assert.ok(hpOf(resolve("avg", scared, [target()], strike())) > hpOf(resolve("avg", actor(), [target()], strike())));
});

test("resolveActionHelper: conditions on attack rolls reach spell attacks as well as Strikes", () => {
    const bolt = strike({ category: "spell", check: { actorStat: "spellAttack", targetStat: "ac" } });
    const rolledWith = effects => resolve("avg", actor({ effects }), [target()], bolt).log.lines[0].roll.left;
    const manual = { value: 1, duration: { type: "manual" } };
    //A spell DC of 24 is a spell attack of +14
    assert.match(rolledWith([]).label, /\+14$/);
    assert.match(rolledWith([{ slug: "prone", ...manual }]).label, /\+12$/, "prone is -2 to attack rolls");
    assert.match(rolledWith([{ slug: "inspired-courage", ...manual }]).label, /\+15$/, "Courageous Anthem is +1 to attack rolls");
    const scared = rolledWith([{ slug: "frightened", ...manual }, { slug: "prone", ...manual }]);
    assert.match(scared.label, /\+11$/, "a status and a circumstance penalty both count");
    assert.deepEqual(scared.breakdown.map(b => b.source).sort(), ["frightened", "prone"]);
});
