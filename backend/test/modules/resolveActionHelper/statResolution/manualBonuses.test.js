import { test } from "node:test";
import assert from "node:assert/strict";
import applyStatChanges from "../../../../modules/resolveActionHelper/statResolution.ts";
import { character } from "./fixtures.js";

test("applyStatChanges: a negative manual bonus is read as a penalty of that type", () => {
    const out = applyStatChanges({ ac: { circumstance: -2 } }, character());
    assert.equal(out.stats.attributes.ac, 18);
});

test("applyStatChanges: a weapon attack bonus reaches both attack stats", () => {
    const out = applyStatChanges({ weapon: { attack: { item: 1 } } }, character());
    assert.equal(out.stats.attributes.strHit, 13);
    assert.equal(out.stats.attributes.dexHit, 11);
});

test("applyStatChanges: a spell attack bonus lands on the DC stat and its damage half is discarded", () => {
    //dc.damage is an object, and adding it as a number gives NaN
    const out = applyStatChanges({ dc: { attack: { status: 2 }, damage: { bonusDice: { numRolled: 1 } } } }, character());
    assert.equal(out.stats.attributes.dc, 27);
    assert.ok(Number.isFinite(out.stats.attributes.dc));
});

test("applyStatChanges: a bonus to a stat the character does not have is ignored", () => {
    const out = applyStatChanges({ notAStat: { status: 5 } }, character());
    assert.deepEqual(out.stats.attributes, character().stats.attributes);
    assert.equal(out.stats.notAStat, undefined);
});
