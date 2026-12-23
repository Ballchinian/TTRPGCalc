import { test } from "node:test";
import assert from "node:assert/strict";
import { actor, target, weapon, saveSpell, run, first } from "./fixtures.js";

test("formatAction: an attack reads the target's AC as a full DC and the actor's attack stat", () => {
    const entry = first("avg", actor(), [target()], weapon());
    assert.equal(entry.targetDC.name, "ac");
    assert.equal(entry.targetDC.value, 22, "AC is stored as a DC already, no conversion");
    assert.equal(entry.rollModifier.name, "strHit");
    assert.equal(entry.rollModifier.value, 14);
    assert.equal(entry.reverseOutcome, false);
    assert.equal(entry.actionType, "roll");
});

test("formatAction: a skill-versus-save action converts the save modifier into a DC", () => {
    //Trip: Athletics against the target's Reflex DC, which is the modifier plus 10
    const entry = first("avg", actor(), [target()], "Trip");
    assert.equal(entry.targetDC.name, "reflex");
    assert.equal(entry.targetDC.value, 19, "Reflex +9 becomes DC 19");
    assert.equal(entry.rollModifier.name, "athletics");
    assert.equal(entry.rollModifier.value, 12);
});

test("formatAction: a save spell swaps the roles, so the target rolls against the actor's spell DC", () => {
    const entry = first("avg", actor(), [target()], saveSpell());
    assert.equal(entry.reverseOutcome, true);
    assert.equal(entry.targetDC.name, "dc");
    assert.equal(entry.targetDC.value, 24, "the spell DC is a full DC, not a modifier");
    assert.equal(entry.rollModifier.name, "reflex");
    assert.equal(entry.rollModifier.value, 9, "the target's save modifier is what gets rolled");
});

test("formatAction: a save stat implies a reversed roll even with no explicit flag", () => {
    const spell = saveSpell({ check: { actorStat: "dc", targetStat: "will" } });
    const entry = first("avg", actor(), [target()], spell);
    assert.equal(entry.reverseOutcome, true);
    assert.equal(entry.rollModifier.value, 13);
});

test("formatAction: a spell attack rolls the spell attack modifier, which is the DC minus 10", () => {
    const spellAttack = saveSpell({
        name: "Produce Flame",
        check: { actorStat: "strHit", targetStat: "ac", reverseOutcome: false },
    });
    const entry = first("avg", actor(), [target()], spellAttack);
    assert.equal(entry.rollModifier.name, "spellAttack");
    assert.equal(entry.rollModifier.value, 14, "spell DC 24 minus 10, not the weapon attack stat");
});

test("formatAction: a stat that was saved blank reads as 0 instead of poisoning the comparison", () => {
    //NaN comparisons are always false, which would make every roll a success
    const broken = target();
    broken.stats.attributes.ac = NaN;
    const entry = first("avg", actor(), [broken], weapon());
    assert.equal(entry.targetDC.value, 0);
    assert.ok(Number.isFinite(entry.targetDC.value));
});

test("formatAction: one entry per target, each carrying its own DC", () => {
    const weak = target({ id: "t2", name: "Kobold" });
    weak.stats.attributes.ac = 15;
    const { entries } = run("avg", actor(), [target(), weak], weapon());
    assert.equal(entries.length, 2);
    assert.deepEqual(entries.map(e => e.targetDC.value), [22, 15]);
    assert.deepEqual(entries.map(e => e.name), ["Goblin", "Kobold"]);
});

test("formatAction: finesse takes the better of the two attack stats", () => {
    const finesseWeapon = weapon({ traits: [{ name: "attack" }, { name: "finesse" }] });
    //Strength is the higher of the two here, so it stays
    assert.equal(first("avg", actor(), [target()], finesseWeapon).rollModifier.value, 14);
    //With a better Dexterity, finesse switches
    const dexy = actor();
    dexy.stats.attributes.dexHit = 17;
    assert.equal(first("avg", dexy, [target()], finesseWeapon).rollModifier.value, 17);
});

test("formatAction: a ranged weapon always uses Dexterity, even when Strength is higher", () => {
    const bow = weapon({ traits: [{ name: "attack" }, { name: "ranged" }] });
    assert.equal(first("avg", actor(), [target()], bow).rollModifier.value, 9);
});

test("formatAction: a shot past the first range increment takes -2 for each one", () => {
    const bow = (rangeIncrement) => weapon({ name: "Longbow", group: "bow", traits: [{ name: "attack" }, { name: "ranged" }], rangeIncrement });
    //Dexterity 9 inside the first increment, then -2 per increment beyond it
    assert.equal(first("avg", actor(), [target()], bow(1)).rollModifier.value, 9);
    assert.equal(first("avg", actor(), [target()], bow(2)).rollModifier.value, 7);
    assert.equal(first("avg", actor(), [target()], bow(6)).rollModifier.value, -1);
    //Nothing chosen is the same as being inside the first increment
    assert.equal(first("avg", actor(), [target()], bow(undefined)).rollModifier.value, 9);
});

test("formatAction: the range penalty names the increment it came from", () => {
    const bow = weapon({ name: "Longbow", group: "bow", traits: [{ name: "attack" }, { name: "ranged" }], rangeIncrement: 3 });
    const entry = first("avg", actor(), [target()], bow);
    assert.deepEqual(entry.rollModifier.breakdown.at(-1), { source: "Range (increment 3)", valueChange: -4 });
});

test("formatAction: a melee weapon has no range increment to be penalised for", () => {
    //The prompt never offers one, but a body that carries one anyway must not move a sword's numbers
    const sword = weapon({ rangeIncrement: 4 });
    assert.equal(first("avg", actor(), [target()], sword).rollModifier.value, 14);
});

test("formatAction: a weapon in a ranged group is ranged whether or not it carries the trait", () => {
    //The class-feature filters read the group, so a hand-built bow with no trait has to agree with them
    const bow = weapon({ name: "Shortbow", group: "bow" });
    assert.equal(first("avg", actor(), [target()], bow).rollModifier.value, 9, "rolls Dexterity");
    assert.equal(first("avg", actor(), [target()], bow).effects.find(e => e.type === "damage").number.modifier, 0);
});

test("formatAction: a substituted attack stat is used when it beats the one the Strike would roll", () => {
    //actor(): strHit 14, dexHit 9. An investigator's INT Hit of 16 is the better roll
    const clever = actor();
    clever.stats.attributes.intHit = 16;
    const devisedStrike = weapon({ attackStatOverride: "intHit" });
    const entry = first("avg", clever, [target()], devisedStrike);
    assert.equal(entry.rollModifier.value, 16);
    assert.equal(entry.rollModifier.name, "intHit", "and the log says which stat was rolled");
});

test("formatAction: the substitution is declined when it would be the worse roll", () => {
    //The investigator chooses whether to substitute, so a worse Intelligence is simply not used
    const entry = first("avg", actor({ stats: { ...actor().stats, attributes: { ...actor().stats.attributes, intHit: 5 } } }), [target()], weapon({ attackStatOverride: "intHit" }));
    assert.equal(entry.rollModifier.value, 14);
    assert.equal(entry.rollModifier.name, "strHit");
});

test("formatAction: a save never substitutes, because the target is the one rolling", () => {
    const spell = saveSpell({ attackStatOverride: "intHit" });
    const clever = actor();
    clever.stats.attributes.intHit = 30;
    assert.equal(first("avg", clever, [target()], spell).rollModifier.name, "reflex");
});

test("formatAction: a pre-rolled d20 is the Strike's roll instead of a fresh one", () => {
    const devisedStrike = weapon({ attackRollOverride: 3 });
    //A 3 against AC 22 with +14 is a miss, and it is a miss every single time
    for (let i = 0; i < 20; i++) {
        const entry = first("luck", actor(), [target()], devisedStrike);
        assert.equal(entry.diceResult, 3);
        assert.equal(entry.outcomeKey, "failure");
    }
});
