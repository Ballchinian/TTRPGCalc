import { test } from "node:test";
import assert from "node:assert/strict";
import { injectStrikeRider, injectStrikeAugments } from "../../../../modules/classFeatures/classFeatureResolution.ts";
import { actor, targetChar, rapier, greatsword, ridersOn, riderFrom, swashbuckler } from "./fixtures.js";

test("injectStrikeRider: Precise Strike adds its configured damage while panache is held", () => {
    const out = injectStrikeRider(rapier(), swashbuckler(), { optionId: "preciseStrike" });
    const rider = riderFrom(out, "success", "panache");
    assert.deepEqual(rider.number, { numRolled: 0, diceRolled: 1, modifier: 2 });
    assert.equal(rider.category, "precision");
    assert.equal(rider._augment.label, "Precise Strike");
    assert.equal(riderFrom(out, "criticalSuccess", "panache").multiplier, 2);
});

test("injectStrikeRider: a Finisher uses the configured dice instead", () => {
    const rider = riderFrom(injectStrikeRider(rapier(), swashbuckler(), { optionId: "finisher" }), "success", "panache");
    assert.deepEqual(rider.number, { numRolled: 2, diceRolled: 6, modifier: 0 });
    assert.equal(rider._augment.label, "Precise Strike Finisher");
});

test("injectStrikeRider: without panache there is no rider to add", () => {
    const noPanache = swashbuckler({ effects: [] });
    assert.deepEqual(ridersOn(injectStrikeRider(rapier(), noPanache, { optionId: "preciseStrike" }), "success"), []);
});

test("injectStrikeRider: an agile melee weapon qualifies even without finesse", () => {
    const lightHammer = rapier({ name: "Light Hammer", group: "hammer", traits: [{ name: "attack" }, { name: "agile" }] });
    const out = injectStrikeRider(lightHammer, swashbuckler(), { optionId: "preciseStrike" });
    assert.equal(riderFrom(out, "success", "panache").number.modifier, 2);
});

test("injectStrikeRider: the weapon still has to qualify", () => {
    assert.deepEqual(ridersOn(injectStrikeRider(greatsword(), swashbuckler(), { optionId: "preciseStrike" }), "success"), []);
});

test("injectStrikeRider: choosing a normal Strike adds nothing", () => {
    const weapon = rapier();
    assert.equal(injectStrikeRider(weapon, swashbuckler(), { optionId: "normal" }), weapon);
});

test("injectStrikeRider: no choice, an unknown choice, or a non-weapon all leave the action alone", () => {
    const weapon = rapier();
    assert.equal(injectStrikeRider(weapon, swashbuckler(), null), weapon);
    assert.equal(injectStrikeRider(weapon, swashbuckler(), { optionId: "nonsense" }), weapon);
    const spell = rapier({ category: "spell" });
    assert.equal(injectStrikeRider(spell, swashbuckler(), { optionId: "preciseStrike" }), spell);
});

test("injectStrikeRider: a character with no class option gets no rider", () => {
    const weapon = rapier();
    assert.equal(injectStrikeRider(weapon, actor(), { optionId: "preciseStrike" }), weapon);
});

test("a chosen rider and a passive augment both apply to the same Strike", () => {
    const both = swashbuckler({ effects: [{ slug: "panache", value: 1 }, { slug: "rage", value: 2 }] });
    const out = injectStrikeAugments(injectStrikeRider(rapier(), both, { optionId: "preciseStrike" }), both, [targetChar()]);
    const sources = ridersOn(out, "success").map(r => r._augment.source).sort();
    assert.deepEqual(sources, ["panache", "rage"]);
});
