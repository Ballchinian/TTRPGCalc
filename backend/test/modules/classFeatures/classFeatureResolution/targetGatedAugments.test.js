import { test } from "node:test";
import assert from "node:assert/strict";
import { injectStrikeAugments, spendsFromEffects } from "../../../../modules/classFeatures/classFeatureResolution.ts";
import { actor, targetChar, rapier, greatsword, longbow, ridersOn, riderFrom } from "./fixtures.js";

test("injectStrikeAugments: Sneak Attack applies only against an off-guard target", () => {
    const rogue = actor({ classOption: { feature: "rogue", config: { sneakDice: { numRolled: 1, diceRolled: 6 } } } });
    const offGuard = targetChar([{ slug: "off-guard", value: 1 }]);

    const applied = riderFrom(injectStrikeAugments(rapier(), rogue, [offGuard]), "success", "off-guard");
    assert.deepEqual(applied.number, { numRolled: 1, diceRolled: 6, modifier: 0 });
    assert.equal(applied.category, "precision");
    assert.equal(applied._augment.label, "Sneak Attack");

    assert.deepEqual(ridersOn(injectStrikeAugments(rapier(), rogue, [targetChar()]), "success"), [], "a target on guard gives nothing");
});

test("injectStrikeAugments: Sneak Attack needs a qualifying weapon", () => {
    const rogue = actor({ classOption: { feature: "rogue", config: { sneakDice: { numRolled: 1, diceRolled: 6 } } } });
    const offGuard = targetChar([{ slug: "off-guard", value: 1 }]);
    assert.deepEqual(ridersOn(injectStrikeAugments(greatsword(), rogue, [offGuard]), "success"), []);
    assert.ok(riderFrom(injectStrikeAugments(longbow(), rogue, [offGuard]), "success", "off-guard"));
});

test("injectStrikeAugments: a target-gated rider is skipped when the Strike is not single-target", () => {
    const rogue = actor({ classOption: { feature: "rogue", config: { sneakDice: { numRolled: 1, diceRolled: 6 } } } });
    const offGuard = targetChar([{ slug: "off-guard", value: 1 }]);
    const second = targetChar([{ slug: "off-guard", value: 1 }], { id: "t2", name: "Kobold" });
    assert.deepEqual(ridersOn(injectStrikeAugments(rapier(), rogue, [offGuard, second]), "success"), []);
});

test("injectStrikeAugments: the Ranger's precision edge lands on any Strike until one hits", () => {
    const ranger = mapAttacks => actor({
        mapAttacks,
        classOption: { feature: "ranger", config: { precisionDie: { numRolled: 1, diceRolled: 8 } } },
    });
    const prey = targetChar([{ slug: "hunted-prey", value: 1 }]);

    const first = riderFrom(injectStrikeAugments(rapier(), ranger(0), [prey]), "success", "hunted-prey");
    assert.deepEqual(first.number, { numRolled: 1, diceRolled: 8, modifier: 0 });
    const second = riderFrom(injectStrikeAugments(rapier(), ranger(1), [prey]), "success", "hunted-prey");
    assert.deepEqual(second.number, { numRolled: 1, diceRolled: 8, modifier: 0 }, "a later attack still gets it");
    assert.equal(first._spends, "precisionEdge");
});

test("injectStrikeAugments: the precision edge is gone once a Strike has already spent it", () => {
    const spentRanger = actor({
        mapAttacks: 1,
        spentRiders: ["precisionEdge"],
        classOption: { feature: "ranger", config: { precisionDie: { numRolled: 1, diceRolled: 8 } } },
    });
    const prey = targetChar([{ slug: "hunted-prey", value: 1 }]);
    assert.deepEqual(ridersOn(injectStrikeAugments(rapier(), spentRanger, [prey]), "success"), []);
});

test("spendsFromEffects: names each once-per-turn rider a landed Strike retires, once", () => {
    assert.deepEqual(spendsFromEffects([
        { _spends: "precisionEdge" }, { type: "damage" }, { _spends: "precisionEdge" },
    ]), ["precisionEdge"]);
    assert.deepEqual(spendsFromEffects(undefined), []);
});

test("injectStrikeAugments: a rider with nothing configured is skipped rather than adding zero", () => {
    const rogue = actor({ classOption: { feature: "rogue", config: {} } });
    const offGuard = targetChar([{ slug: "off-guard", value: 1 }]);
    assert.deepEqual(ridersOn(injectStrikeAugments(rapier(), rogue, [offGuard]), "success"), []);
});

test("injectStrikeAugments: Sneak Attack lands on a creature the rogue is hidden from", () => {
    const hiddenFrom = against => actor({
        effects: [{ slug: "hidden", value: 1, ...(against && { against }) }],
        classOption: { feature: "rogue", config: { sneakDice: { numRolled: 1, diceRolled: 6 } } },
    });
    assert.ok(riderFrom(injectStrikeAugments(rapier(), hiddenFrom(), [targetChar()]), "success", "off-guard"));
    assert.deepEqual(ridersOn(injectStrikeAugments(rapier(), hiddenFrom(["t2"]), [targetChar()]), "success"), [], "this one can see the rogue");
});

test("injectStrikeAugments: Sneak Attack ignores an off-guard that is only against somebody else", () => {
    const rogue = actor({ classOption: { feature: "rogue", config: { sneakDice: { numRolled: 1, diceRolled: 6 } } } });
    const feintedBy = id => targetChar([{ slug: "off-guard", value: 1, against: [id] }]);
    assert.deepEqual(ridersOn(injectStrikeAugments(rapier(), rogue, [feintedBy("a2")]), "success"), []);
    assert.ok(riderFrom(injectStrikeAugments(rapier(), rogue, [feintedBy("a1")]), "success", "off-guard"));
});
