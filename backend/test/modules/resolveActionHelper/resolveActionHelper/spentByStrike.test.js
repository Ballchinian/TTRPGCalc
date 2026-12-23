import { test } from "node:test";
import assert from "node:assert/strict";
import { actor, target, strike, resolve } from "./fixtures.js";

test("resolveActionHelper: a condition the Strike consumes is gone whether it hit or missed", () => {
    const monk = actor({ effects: [{ slug: "inner-upheaval", value: 1, duration: { type: "currentTurn" } }] });
    const spender = strike({ consumesConditions: ["inner-upheaval"] });
    assert.deepEqual(resolve("avg", monk, [target()], spender).updatedActiveActor.effects, []);
    const tough = target({ stats: { ...target().stats, attributes: { ...target().stats.attributes, ac: 40 } } });
    assert.deepEqual(resolve("avg", monk, [tough], spender).updatedActiveActor.effects, []);
});

test("resolveActionHelper: other conditions on the actor are left where they are", () => {
    const monk = actor({ effects: [
        { slug: "inner-upheaval", value: 1, duration: { type: "currentTurn" } },
        { slug: "rage", value: 2, duration: { type: "manual" } },
    ]});
    const out = resolve("avg", monk, [target()], strike({ consumesConditions: ["inner-upheaval"] }));
    assert.deepEqual(out.updatedActiveActor.effects.map(e => e.slug), ["rage"]);
});

const strikeWithRider = () => strike({
    outcomes: {
        criticalSuccess: { text: "", effects: [{ type: "damage", damageType: "slashing", number: { numRolled: 1, diceRolled: 8, modifier: 0 }, multiplier: 2, _classRider: true, _spends: "precisionEdge" }] },
        success: { text: "", effects: [{ type: "damage", damageType: "slashing", number: { numRolled: 1, diceRolled: 8, modifier: 0 }, multiplier: 1, _classRider: true, _spends: "precisionEdge" }] },
        failure: { text: "", effects: [] },
        criticalFailure: { text: "", effects: [] },
    },
});

test("resolveActionHelper: a landed Strike retires the once-per-turn rider it used", () => {
    const result = resolve("avg", actor(), [target()], strikeWithRider());
    assert.deepEqual(result.updatedActiveActor.spentRiders, ["precisionEdge"]);
});

test("resolveActionHelper: a Strike that most likely misses keeps the rider for the next one", () => {
    const tough = target({ stats: { ...target().stats, attributes: { ...target().stats.attributes, ac: 40 } } });
    const result = resolve("avg", actor(), [tough], strikeWithRider());
    assert.equal(result.updatedActiveActor.spentRiders, undefined);
});

test("resolveActionHelper: choose mode leaves the spend to the commit, which knows the outcome", () => {
    const result = resolve("choose", actor(), [target()], strikeWithRider());
    assert.equal(result.updatedActiveActor.spentRiders, undefined);
});

test("resolveActionHelper: an attack advances the actor's attack counter", () => {
    assert.equal(resolve("avg", actor(), [target()], strike()).updatedActiveActor.mapAttacks, 1);
    assert.equal(resolve("avg", actor({ mapAttacks: 1 }), [target()], strike()).updatedActiveActor.mapAttacks, 2);
    assert.equal(resolve("avg", actor({ mapAttacks: 2 }), [target()], strike()).updatedActiveActor.mapAttacks, 2);
});
