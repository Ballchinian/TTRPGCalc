import { test } from "node:test";
import assert from "node:assert/strict";
import { withResistedOutcomes } from "../../../../modules/resolveActionHelper/outcomePreviews.ts";
import { actor, target, resolve, hpOf } from "./fixtures.js";

//Impossible Magic: in Arcane Cascade you gain resistance to damage from spells equal to the stance's extra damage

const inCascade = (value, overrides = {}) =>
    target({ effects: [{ slug: "arcane-cascade", value, duration: { type: "manual" } }], ...overrides });

const flat = (amount, damageType) => ({
    type: "damage", multiplier: 1, number: { numRolled: 0, diceRolled: 1, modifier: amount }, ...(damageType && { damageType }),
});

const spell = (effects, overrides = {}) => ({
    name: "Bolt", type: "automatic", category: "spell", rank: 1, targetType: "single", actionCost: 2, traits: [], effects, ...overrides,
});

const hpAfter = (struck, action, mode = "luck") => hpOf(resolve(mode, actor(), [struck], action));

test("Arcane Cascade: a spell deals less damage by the value of the stance", () => {
    for (const mode of ["luck", "avg"]) {
        assert.equal(hpAfter(target(), spell([flat(10, "fire")]), mode), 50, `${mode}: no stance`);
        assert.equal(hpAfter(inCascade(1), spell([flat(10, "fire")]), mode), 51, `${mode}: stance 1`);
        assert.equal(hpAfter(inCascade(3), spell([flat(10, "fire")]), mode), 53, `${mode}: stance 3`);
    }
});

test("Arcane Cascade: a weapon's damage is not resisted", () => {
    assert.equal(hpAfter(inCascade(3), spell([flat(10, "fire")], { category: "weapon" })), 50);
});

test("Arcane Cascade: a focus spell granted by a class is a spell too", () => {
    const surge = spell([flat(10, "electricity")], { category: undefined, traits: [{ name: "focus" }] });
    assert.equal(hpAfter(inCascade(2), surge), 52);
});

test("Arcane Cascade: damage with no type is still damage from a spell", () => {
    assert.equal(hpAfter(inCascade(2), spell([flat(10)])), 52);
});

test("Arcane Cascade: each damage type of a spell is resisted once", () => {
    assert.equal(hpAfter(inCascade(2), spell([flat(10, "fire"), flat(10, "cold")])), 44);
    assert.equal(hpAfter(inCascade(2), spell([flat(10, "fire"), flat(10, "fire")])), 42);
});

test("Arcane Cascade: only the highest resistance that applies is used", () => {
    const resisting = value => inCascade(2, { resistances: [{ damageType: "Fire", value }] });
    assert.equal(hpAfter(resisting(5), spell([flat(10, "fire")])), 55);
    assert.equal(hpAfter(resisting(1), spell([flat(10, "fire")])), 52);
});

test("Arcane Cascade: the outcomes offered to pick from are resisted as well", () => {
    const outcome = { text: "", effects: [flat(10, "fire")] };
    const rolled = spell(undefined, {
        type: "roll", check: { actorStat: "dc", targetStat: "reflex" },
        outcomes: { criticalSuccess: outcome, success: outcome, failure: outcome, criticalFailure: outcome },
    });
    const { pendingOutcomes } = resolve("choose", actor(), [inCascade(2)], rolled);
    const [damage] = pendingOutcomes[0].resolvedOutcomes.failure;
    assert.equal(damage.resolvedValue, 8);
    assert.equal(damage.exactValue, 8);
});

test("Arcane Cascade: the log's other outcomes are resisted as well", () => {
    const entry = { actionType: "roll", reverseOutcome: true, fromSpell: true, outcomeEffects: { failure: { effects: [flat(10, "fire")] } } };
    const [damage] = withResistedOutcomes(entry, inCascade(2)).outcomeEffects.failure.effects;
    assert.equal(damage._rawDamage, 8);
    assert.deepEqual(damage._damageModifiers, [{ kind: "resistance", value: 2, delta: -2 }]);
});
