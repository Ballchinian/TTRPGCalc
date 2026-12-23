import { test } from "node:test";
import assert from "node:assert/strict";
import { injectStrikeAugments } from "../../../../modules/classFeatures/classFeatureResolution.ts";
import { actor, targetChar, rapier, greatsword, ridersOn, riderFrom } from "./fixtures.js";

const devised = (extra = {}) => actor({ effects: [{ slug: "devised", value: 2, ...extra }] });

test("injectStrikeAugments: Strategic Strike needs an agile or finesse weapon", () => {
    const rider = riderFrom(injectStrikeAugments(rapier(), devised(), [targetChar()]), "success", "devised");
    assert.deepEqual(rider.number, { numRolled: 2, diceRolled: 6, modifier: 0 });
    assert.equal(rider.category, "precision");
    const plain = injectStrikeAugments(greatsword(), devised(), [targetChar()]);
    assert.deepEqual(ridersOn(plain, "success"), []);
    assert.equal(plain.attackStatOverride, undefined);
});

test("injectStrikeAugments: a devised Strike offers Intelligence in place of its usual attack stat", () => {
    assert.equal(injectStrikeAugments(rapier(), devised(), [targetChar()]).attackStatOverride, "intHit");
});

test("injectStrikeAugments: the d20 rolled when the stratagem was devised rides along", () => {
    const out = injectStrikeAugments(rapier(), devised({ preRolledAttack: 17 }), [targetChar()]);
    assert.equal(out.attackRollOverride, 17);
    assert.equal(injectStrikeAugments(rapier(), devised(), [targetChar()]).attackRollOverride, undefined);
});

test("injectStrikeAugments: the Strike that uses the stratagem spends it", () => {
    assert.deepEqual(injectStrikeAugments(rapier(), devised(), [targetChar()]).consumesConditions, ["devised"]);
});

test("injectStrikeAugments: a Strike the stratagem never reached does not spend it", () => {
    assert.equal(injectStrikeAugments(greatsword(), devised(), [targetChar()]).consumesConditions, undefined);
});
