import { test } from "node:test";
import assert from "node:assert/strict";
import { getStat, addToStat } from "../../utility/statAccess.ts";
import { character } from "../modules/resolveActionHelper/statResolution/fixtures.js";

test("getStat: finds a stat in any namespace, and at the top level", () => {
    const { stats } = character();
    assert.equal(getStat(stats, "ac"), 20);
    assert.equal(getStat(stats, "will"), 12);
    assert.equal(getStat(stats, "athletics"), 9);
    assert.equal(getStat(stats, "perception"), 6);
    assert.equal(getStat(stats, "currentHealth"), 50);
});

test("getStat: reports a missing stat as undefined rather than 0", () => {
    assert.equal(getStat(character().stats, "telepathy"), undefined);
    assert.equal(getStat(null, "ac"), undefined);
});

test("addToStat: adds inside the namespace that holds the stat", () => {
    const { stats } = character();
    addToStat(stats, "ac", -2);
    addToStat(stats, "will", 1);
    addToStat(stats, "perception", 3);
    assert.equal(stats.attributes.ac, 18);
    assert.equal(stats.saves.will, 13);
    assert.equal(stats.perception, 9);
});

test("addToStat: an unknown stat is a no-op, not a new top-level key", () => {
    const { stats } = character();
    addToStat(stats, "telepathy", 4);
    assert.ok(!("telepathy" in stats));
});
