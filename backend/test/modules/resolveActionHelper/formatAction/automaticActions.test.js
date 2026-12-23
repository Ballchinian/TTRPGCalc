import { test } from "node:test";
import assert from "node:assert/strict";
import { actor, target, run } from "./fixtures.js";

test("formatAction: an automatic action returns its effects with no roll attached", () => {
    const { entries, newMapAttacks } = run("avg", actor(), [], "Stand");
    assert.equal(entries.length, 1);
    assert.equal(entries[0].actionType, "automatic");
    assert.equal(entries[0].targetDC, undefined);
    assert.deepEqual(entries[0].effects, [{ type: "removeCondition", condition: "prone", target: "activeActor" }]);
    assert.equal(newMapAttacks, null);
});

test("formatAction: a self-targeted automatic action falls back to the actor as its own target", () => {
    const entry = run("avg", actor(), [], "Stand").entries[0];
    assert.equal(entry.id, "a1");
    assert.equal(entry.name, "Valeros");
});

test("formatAction: an unregistered action type resolves to nothing rather than throwing", () => {
    const realError = console.error;
    try {
        console.error = () => {};
        const result = run("avg", actor(), [target()], { name: "Mystery", type: "telepathy" });
        assert.deepEqual(result, { entries: [], newMapAttacks: null });
    } finally {
        console.error = realError;
    }
});
