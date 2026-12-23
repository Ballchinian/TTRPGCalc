import { test } from "node:test";
import assert from "node:assert/strict";
import { actor, target, weapon, saveSpell, run, first } from "./fixtures.js";

test("formatAction: the first attack of a turn takes no penalty but arms the next one", () => {
    const { entries, newMapAttacks } = run("avg", actor(), [target()], weapon());
    assert.equal(entries[0].rollModifier.value, 14);
    assert.ok(!entries[0].rollModifier.breakdown.some(b => b.source === "MAP"));
    assert.equal(newMapAttacks, 1);
});

test("formatAction: the second and third attacks take -5 and -10", () => {
    const second = run("avg", actor({ mapAttacks: 1 }), [target()], weapon());
    assert.equal(second.entries[0].rollModifier.value, 9);
    assert.deepEqual(
        second.entries[0].rollModifier.breakdown.find(b => b.source === "MAP"),
        { source: "MAP", valueChange: -5 },
    );
    assert.equal(second.newMapAttacks, 2);

    const third = run("avg", actor({ mapAttacks: 2 }), [target()], weapon());
    assert.equal(third.entries[0].rollModifier.value, 4);
    assert.equal(third.newMapAttacks, 2, "the counter stops at the third attack");
});

test("formatAction: a rider with a mapCost charges that many attacks at once", () => {
    //Vicious Swing is two actions and counts as two attacks, so the next Strike swings at -10
    const viciousSwing = weapon({ mapCost: 2 });
    const opening = run("avg", actor(), [target()], viciousSwing);
    assert.ok(!opening.entries[0].rollModifier.breakdown.some(b => b.source === "MAP"), "the swing itself is unpenalised");
    assert.equal(opening.newMapAttacks, 2);
    //Still clamped at the third slot when it lands on an already-spent attack
    assert.equal(run("avg", actor({ mapAttacks: 1 }), [target()], viciousSwing).newMapAttacks, 2);
});

test("formatAction: an agile weapon takes -4 and -8 instead", () => {
    const agile = weapon({ traits: [{ name: "attack" }, { name: "agile" }] });
    assert.equal(first("avg", actor({ mapAttacks: 1 }), [target()], agile).rollModifier.value, 10);
    assert.equal(first("avg", actor({ mapAttacks: 2 }), [target()], agile).rollModifier.value, 6);
});

test("formatAction: an action with no attack trait neither takes nor arms the penalty", () => {
    const spell = saveSpell();
    const { entries, newMapAttacks } = run("avg", actor({ mapAttacks: 2 }), [target()], spell);
    assert.equal(entries[0].targetDC.value, 24, "an untouched spell DC");
    assert.equal(newMapAttacks, null);
});

test("formatAction: on a reversed roll the penalty comes off the actor's DC instead", () => {
    //The actor owns the number being rolled against, so that is where the penalty has to land
    const attackSpell = saveSpell({ traits: [{ name: "attack" }] });
    const entry = first("avg", actor({ mapAttacks: 1 }), [target()], attackSpell);
    assert.equal(entry.targetDC.value, 19, "spell DC 24 less the -5 penalty");
    assert.deepEqual(entry.targetDC.breakdown.find(b => b.source === "MAP"), { source: "MAP", valueChange: -5 });
    assert.equal(entry.rollModifier.value, 9, "the target's save is untouched");
});
