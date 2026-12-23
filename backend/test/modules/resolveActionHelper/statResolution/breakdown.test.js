import { test } from "node:test";
import assert from "node:assert/strict";
import applyStatChanges from "../../../../modules/resolveActionHelper/statResolution.ts";
import { character, cond } from "./fixtures.js";

test("applyStatChanges: records each contribution with its source, size and type", () => {
    const out = applyStatChanges({ ac: { item: 1 } }, character([cond("frightened", 2), cond("off-guard", 1)]));
    const ac = out._breakdown.ac;
    assert.deepEqual(
        [...ac].sort((a, b) => a.source.localeCompare(b.source)),
        [
            { source: "frightened", valueChange: -2, type: "status" },
            { source: "item bonus", valueChange: 1, type: "item" },
            { source: "off-guard", valueChange: -2, type: "circumstance" },
        ],
    );
});

test("applyStatChanges: an untouched stat gets no breakdown entry at all", () => {
    const out = applyStatChanges({}, character([cond("clumsy", 1)]));
    assert.ok(out._breakdown.ac, "AC is affected by clumsy");
    assert.equal(out._breakdown.athletics, undefined, "athletics is not");
});

test("applyStatChanges: the breakdown names only the source that actually applied", () => {
    const out = applyStatChanges({}, character([cond("frightened", 3), cond("clumsy", 1)]));
    const sources = out._breakdown.ac.map(b => b.source);
    assert.deepEqual(sources, ["frightened"]);
});
