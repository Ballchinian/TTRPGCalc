import { test } from "node:test";
import assert from "node:assert/strict";
import { actor, target, damageEffect, weapon, saveSpell, first } from "./fixtures.js";

test("formatAction: a potency rune adds to the attack roll and says so in the breakdown", () => {
    const entry = first("avg", actor(), [target()], weapon({ potency: 2 }));
    assert.equal(entry.rollModifier.value, 16);
    assert.deepEqual(
        entry.rollModifier.breakdown.find(b => b.source === "Potency rune"),
        { source: "Potency rune", valueChange: 2 },
    );
});

test("formatAction: a potency rune on a spell is ignored", () => {
    //Potency is a weapon rune; a spell carrying the field must not quietly gain an attack bonus
    const entry = first("avg", actor(), [target()], saveSpell({ potency: 3 }));
    assert.equal(entry.targetDC.value, 24);
    assert.ok(!entry.rollModifier.breakdown.some(b => b.source === "Potency rune"));
});

test("formatAction: a melee weapon adds the actor's Strength modifier to its damage", () => {
    const entry = first("avg", actor(), [target()], weapon());
    const dmg = entry.effects.find(e => e.type === "damage");
    assert.equal(dmg.number.modifier, 4, "Strength +4 on a 1d8 sword");
    assert.equal(dmg.number.numRolled, 1);
});

test("formatAction: a ranged weapon gets no ability modifier to damage", () => {
    const bow = weapon({ traits: [{ name: "attack" }, { name: "ranged" }] });
    const dmg = first("avg", actor(), [target()], bow).effects.find(e => e.type === "damage");
    assert.equal(dmg.number.modifier, 0);
});

test("formatAction: a thrown weapon adds Strength to damage even though the Strike is ranged", () => {
    const dagger = weapon({ name: "Dagger", traits: [{ name: "attack" }, { name: "ranged" }, { name: "thrown" }] });
    assert.equal(first("avg", actor(), [target()], dagger).effects.find(e => e.type === "damage").number.modifier, 4);
});

test("formatAction: propulsive adds half a positive Strength modifier and all of a negative one", () => {
    const sling = weapon({ name: "Sling", group: "sling", traits: [{ name: "attack" }, { name: "propulsive" }] });
    assert.equal(first("avg", actor(), [target()], sling).effects.find(e => e.type === "damage").number.modifier, 2);
    const weak = actor();
    weak.stats.attributes.str = -3;
    assert.equal(first("avg", weak, [target()], sling).effects.find(e => e.type === "damage").number.modifier, -3);
});

test("formatAction: a melee weapon leaves its persistent rider without the Strength modifier", () => {
    //PF2e adds no ability modifier to persistent damage, and the condition would burn at the
    //inflated value every round of its duration
    const flamingBlade = weapon({
        outcomes: {
            ...weapon().outcomes,
            success: {
                text: "hit",
                effects: [
                    damageEffect(1, 8, 1),
                    { type: "damage", damageType: "fire", category: "persistent", number: { numRolled: 1, diceRolled: 6, modifier: 0 } },
                ],
            },
        },
    });
    const effects = first("avg", actor(), [target()], flamingBlade).effects;
    assert.equal(effects.find(e => e.damageType === "slashing").number.modifier, 4);
    assert.equal(effects.find(e => e.category === "persistent").number.modifier, 0, "1d6 persistent, not 1d6+4");
});

test("formatAction: a striking rune adds weapon dice without touching the modifier", () => {
    const dmg = first("avg", actor(), [target()], weapon({ striking: 1 })).effects.find(e => e.type === "damage");
    assert.equal(dmg.number.numRolled, 2, "1d8 becomes 2d8");
    assert.equal(dmg.number.diceRolled, 8);
    assert.equal(dmg.number.modifier, 4, "Strength still applies once");

    const greater = first("avg", actor(), [target()], weapon({ striking: 2 })).effects.find(e => e.type === "damage");
    assert.equal(greater.number.numRolled, 3);
});

test("formatAction: a spell gets neither striking dice nor a Strength modifier", () => {
    const entry = first("avg", actor(), [target()], saveSpell({ striking: 2 }));
    const dmg = entry.effects.find(e => e.type === "damage");
    assert.equal(dmg.number.numRolled, 6);
    assert.equal(dmg.number.modifier, 0);
});

test("formatAction: the elemental damage trait appends its own die to every outcome", () => {
    const flaming = weapon({
        traits: [{ name: "attack" }, { name: "elementalDamage", data: { element: "fire", diceRolled: "1d6" } }],
    });
    const entry = first("avg", actor(), [target()], flaming);
    const fire = entry.outcomeEffects.criticalSuccess.effects.find(e => e.damageType === "fire");
    assert.deepEqual(fire.number, { numRolled: 1, diceRolled: 6, modifier: 0 });
    //Left without a multiplier on purpose, so the outcome table governs it
    assert.equal(fire.multiplier, undefined);
    assert.ok(entry.outcomeEffects.failure.effects.some(e => e.damageType === "fire"));
});
