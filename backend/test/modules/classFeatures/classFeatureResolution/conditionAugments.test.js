import { test } from "node:test";
import assert from "node:assert/strict";
import { injectStrikeAugments } from "../../../../modules/classFeatures/classFeatureResolution.ts";
import { actor, targetChar, rapier, greatsword, longbow, ridersOn, riderFrom } from "./fixtures.js";

test("injectStrikeAugments: Rage adds its damage to a hit and doubles it on a critical", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 2, duration: { type: "manual" } }] });
    const out = injectStrikeAugments(rapier(), raging, [targetChar()]);

    const onHit = riderFrom(out, "success", "rage");
    assert.deepEqual(onHit.number, { numRolled: 0, diceRolled: 1, modifier: 2 }, "a flat 2, expressed as a modifier with no dice");
    assert.equal(onHit.damageType, "piercing", "damageType 'same' follows the weapon");
    assert.equal(onHit.multiplier, undefined, "a plain hit applies it once");
    assert.deepEqual(onHit._augment, { source: "rage", label: "Rage" });

    assert.equal(riderFrom(out, "criticalSuccess", "rage").multiplier, 2);
});

test("injectStrikeAugments: a miss gains nothing", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 2 }] });
    const out = injectStrikeAugments(rapier(), raging, [targetChar()]);
    assert.deepEqual(ridersOn(out, "failure"), []);
    assert.deepEqual(ridersOn(out, "criticalFailure"), []);
});

test("injectStrikeAugments: the rider is tagged so the weapon's own bonuses are not added to it", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 2 }] });
    assert.equal(riderFrom(injectStrikeAugments(rapier(), raging, [targetChar()]), "success", "rage")._classRider, true);
});

test("injectStrikeAugments: Rage does not apply to a ranged weapon", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 2 }] });
    assert.deepEqual(ridersOn(injectStrikeAugments(longbow(), raging, [targetChar()]), "success"), []);
});

test("injectStrikeAugments: Rage damage is halved on an agile weapon", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 5 }] });
    const shortsword = rapier({ name: "Shortsword", traits: [{ name: "attack" }, { name: "agile" }] });
    assert.equal(riderFrom(injectStrikeAugments(shortsword, raging, [targetChar()]), "success", "rage").number.modifier, 2);
    assert.equal(riderFrom(injectStrikeAugments(rapier(), raging, [targetChar()]), "success", "rage").number.modifier, 5);
});

test("injectStrikeAugments: rage damage of 1 halves away to nothing on an agile weapon", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 1 }] });
    const shortsword = rapier({ name: "Shortsword", traits: [{ name: "attack" }, { name: "agile" }] });
    assert.deepEqual(ridersOn(injectStrikeAugments(shortsword, raging, [targetChar()]), "success"), []);
});

test("injectStrikeAugments: a condition with no damage stored adds nothing", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 0 }] });
    assert.deepEqual(ridersOn(injectStrikeAugments(rapier(), raging, [targetChar()]), "success"), []);
});

test("injectStrikeAugments: Arcane Cascade is melee-only and deals force, not the weapon's type", () => {
    const magus = actor({ effects: [{ slug: "arcane-cascade", value: 1 }] });
    const cascade = riderFrom(injectStrikeAugments(rapier(), magus, [targetChar()]), "success", "arcane-cascade");
    assert.equal(cascade.damageType, "force");
    assert.deepEqual(ridersOn(injectStrikeAugments(longbow(), magus, [targetChar()]), "success"), []);
});

test("injectStrikeAugments: Arcane Cascade takes the damage type named on the sheet", () => {
    //PF2e allows a type dealt by a spell cast in the turn the stance begins, and the sheet stands in for that spell
    const magus = actor({
        effects: [{ slug: "arcane-cascade", value: 1 }],
        classOption: { feature: "magus", config: { cascadeDamage: 1, cascadeDamageType: "Cold" } },
    });
    const cascade = riderFrom(injectStrikeAugments(rapier(), magus, [targetChar()]), "success", "arcane-cascade");
    assert.equal(cascade.damageType, "Cold");
});

test("injectStrikeAugments: a damage type the sheet cannot have produced falls back to force", () => {
    const magus = actor({
        effects: [{ slug: "arcane-cascade", value: 1 }],
        classOption: { feature: "magus", config: { cascadeDamageType: "kindness" } },
    });
    const cascade = riderFrom(injectStrikeAugments(rapier(), magus, [targetChar()]), "success", "arcane-cascade");
    assert.equal(cascade.damageType, "force");
});

test("injectStrikeAugments: Courageous Anthem adds its flat point to any Strike", () => {
    const inspired = actor({ effects: [{ slug: "inspired-courage", value: 1 }] });
    const rider = riderFrom(injectStrikeAugments(greatsword(), inspired, [targetChar()]), "success", "inspired-courage");
    assert.deepEqual(rider.number, { numRolled: 0, diceRolled: 1, modifier: 1 });
    assert.equal(rider.category, "status");
    assert.equal(rider._augment.label, "Courageous Anthem");
});

test("injectStrikeAugments: a dice-valued condition adds that many dice, not that much damage", () => {
    const devised = actor({ effects: [{ slug: "devised", value: 2 }] });
    const rider = riderFrom(injectStrikeAugments(rapier(), devised, [targetChar()]), "success", "devised");
    assert.deepEqual(rider.number, { numRolled: 2, diceRolled: 6, modifier: 0 });
    assert.equal(rider.category, "precision");
});

test("injectStrikeAugments: several conditions each add their own attributable rider", () => {
    const both = actor({ effects: [{ slug: "rage", value: 2 }, { slug: "inspired-courage", value: 1 }] });
    const riders = ridersOn(injectStrikeAugments(rapier(), both, [targetChar()]), "success");
    assert.equal(riders.length, 2);
    assert.deepEqual(riders.map(r => r._augment.source).sort(), ["inspired-courage", "rage"]);
});

test("injectStrikeAugments: leaves anything that is not a weapon alone", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 2 }] });
    const spell = rapier({ category: "spell" });
    assert.equal(injectStrikeAugments(spell, raging, [targetChar()]), spell);
});

test("injectStrikeAugments: Inner Upheaval names itself for consumption by the Strike it buys", () => {
    const monk = actor({ effects: [{ slug: "inner-upheaval", value: 1, duration: { type: "currentTurn" } }] });
    const out = injectStrikeAugments(rapier(), monk, [targetChar()]);
    assert.deepEqual(riderFrom(out, "success", "inner-upheaval").number, { numRolled: 1, diceRolled: 6, modifier: 0 });
    assert.deepEqual(out.consumesConditions, ["inner-upheaval"]);
});

test("injectStrikeAugments: a condition nothing consumes leaves the action unmarked", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 2 }] });
    assert.equal(injectStrikeAugments(rapier(), raging, [targetChar()]).consumesConditions, undefined);
});
