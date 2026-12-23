import { test } from "node:test";
import assert from "node:assert/strict";
import { actor, target, strike, resolve, hpOf } from "./fixtures.js";

test("resolveActionHelper: an off-guard aimed at this attacker lowers the AC it rolls against", () => {
    const feinted = target({ effects: [{ slug: "off-guard", value: 1, against: ["a1"], duration: { type: "manual" } }] });
    const aimed = resolve("avg", actor(), [feinted], strike());
    const elsewhere = resolve("avg", actor({ id: "a2" }), [feinted], strike());
    assert.ok(hpOf(aimed) < hpOf(elsewhere), "the feinter should be hitting more often than a bystander");
});

test("resolveActionHelper: a Strike spends the off-guard that was bought against it", () => {
    const feinted = target({ effects: [{ slug: "off-guard", value: 1, against: ["a1"], consumedByIncomingStrike: true, duration: { type: "manual" } }] });
    const spender = strike({ consumesTargetConditions: [{ targetId: "t1", slug: "off-guard" }] });
    assert.deepEqual(resolve("avg", actor(), [feinted], spender).updatedTargetCharacters[0].effects, []);
});

test("resolveActionHelper: a hidden attacker's target is off-guard to it", () => {
    const sneak = actor({ effects: [{ slug: "hidden", value: 1, duration: { type: "manual" } }] });
    assert.ok(hpOf(resolve("avg", sneak, [target()], strike())) < hpOf(resolve("avg", actor(), [target()], strike())));
});

test("resolveActionHelper: the off-guard of being unseen is never left on the target", () => {
    const sneak = actor({ effects: [{ slug: "undetected", value: 1, duration: { type: "manual" } }] });
    assert.deepEqual(resolve("avg", sneak, [target()], strike()).updatedTargetCharacters[0].effects, []);
});

test("resolveActionHelper: only the creatures named as unable to see you are off-guard", () => {
    const sneak = actor({ effects: [{ slug: "hidden", value: 1, against: ["t2"], duration: { type: "manual" } }] });
    assert.equal(hpOf(resolve("avg", sneak, [target()], strike())), hpOf(resolve("avg", actor(), [target()], strike())));
});

test("resolveActionHelper: a real off-guard applied while unseen still lands on the target", () => {
    const sneak = actor({ effects: [{ slug: "hidden", value: 1, duration: { type: "manual" } }] });
    const applyOffGuard = { text: "", effects: [
        { type: "addCondition", condition: "off-guard", target: "targetCharacters", duration: { type: "manual" } },
    ]};
    const applier = strike({ outcomes: { ...strike().outcomes, success: applyOffGuard, criticalSuccess: applyOffGuard } });
    //AC 1 leaves no face of the die that misses, whatever luck mode rolls
    const easy = target({ stats: { ...target().stats, attributes: { ...target().stats.attributes, ac: 1 } } });
    const stuck = resolve("luck", sneak, [easy], applier).updatedTargetCharacters[0].effects;
    assert.deepEqual(stuck.map(e => e.slug), ["off-guard"], "the applied one is kept");
    assert.ok(!stuck.some(e => e._derived), "and it is the real one, not the derived one");
});
