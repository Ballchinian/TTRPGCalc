import { test } from "node:test";
import assert from "node:assert/strict";
import { injectGrants } from "../../../../modules/classFeatures/classFeatureResolution.ts";
import { actor, swashbuckler } from "./fixtures.js";

test("injectGrants: a bravado action grants panache on the outcomes that call for it", () => {
    const trip = {
        outcomes: {
            criticalSuccess: { effects: [] },
            success: { effects: [] },
            failure: { effects: [] },
            criticalFailure: { effects: [] },
        },
    };
    const out = injectGrants(trip, "Trip", swashbuckler());
    const granted = key => out.outcomes[key].effects.find(e => e.condition === "panache");
    assert.deepEqual(granted("success"), { type: "addCondition", condition: "panache", target: "activeActor", duration: { type: "manual" } });
    assert.ok(granted("criticalSuccess"));
    assert.equal(granted("failure"), undefined, "failing to trip earns nothing");
    assert.equal(granted("criticalFailure"), undefined);
});

test("injectGrants: an action outside the chosen style grants nothing", () => {
    //PF2e: Bon Mot is a bravado action for the Wit style, not the Gymnast
    const module = { outcomes: { success: { effects: [] }, criticalSuccess: { effects: [] }, failure: { effects: [] }, criticalFailure: { effects: [] } } };
    assert.equal(injectGrants(module, "Bon Mot", swashbuckler()), module);
});

test("injectGrants: a class with no grant of its own is untouched", () => {
    const module = { outcomes: { success: { effects: [] }, criticalSuccess: { effects: [] }, failure: { effects: [] }, criticalFailure: { effects: [] } } };
    const barbarian = actor({ classOption: { feature: "barbarian", config: { rageDamage: 2 } } });
    assert.equal(injectGrants(module, "Trip", barbarian), module);
    assert.equal(injectGrants(module, "Trip", actor()), module);
});
