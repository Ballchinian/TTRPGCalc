import { test } from "node:test";
import assert from "node:assert/strict";
import { hydrateFeatureAction } from "../../../../modules/classFeatures/classFeatureResolution.ts";
import rageAction from "../../../../modules/classFeatures/featureActions/rage.ts";

test("hydrateFeatureAction: fills the character's own figures into the Rage action", () => {
    const classOption = { feature: "barbarian", config: { rageDamage: 3, rageTempHP: 15 } };
    const out = hydrateFeatureAction(rageAction, classOption);
    assert.equal(out.effects.find(e => e.type === "addCondition").adjustBy, 3);
    assert.equal(out.effects.find(e => e.type === "tempHP").value, 15);
    assert.equal(rageAction.effects[0].adjustBy, "$rageDamage");
});

test("hydrateFeatureAction: an unconfigured figure resolves to zero rather than staying a token", () => {
    const out = hydrateFeatureAction(rageAction, { feature: "barbarian", config: {} });
    assert.equal(out.effects.find(e => e.type === "tempHP").value, 0);
});

test("hydrateFeatureAction: leaves nested fields such as duration alone", () => {
    const out = hydrateFeatureAction(rageAction, { feature: "barbarian", config: { rageDamage: 3, rageTempHP: 15 } });
    assert.deepEqual(out.effects.find(e => e.type === "addCondition").duration, { type: "manual" });
});

test("hydrateFeatureAction: fills outcome-based actions as well as effect lists", () => {
    const module = {
        name: "Overdrive",
        outcomes: {
            success: { effects: [{ type: "addCondition", condition: "overdrive", adjustBy: "$overdriveDamage" }] },
            failure: { effects: [] },
        },
    };
    const out = hydrateFeatureAction(module, { feature: "inventor", config: { overdriveDamage: 4 } });
    assert.equal(out.outcomes.success.effects[0].adjustBy, 4);
});
