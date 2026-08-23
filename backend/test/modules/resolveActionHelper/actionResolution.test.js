import { test } from "node:test";
import assert from "node:assert/strict";
import { createDamageBudget, applyDamageModifiers, getDamageModInfo, conditionResolution } from "../../../modules/resolveActionHelper/actionResolution.js";
import { applyDamageToPools, tempHPAbsorbed } from "../../../utility/hpPools.js";

//--- applyDamageModifiers: PF2e resistance / weakness / immunity ---

test("applyDamageModifiers: passes damage through untouched with no modifiers", () => {
    assert.equal(applyDamageModifiers(10, "fire", {}), 10);
});

test("applyDamageModifiers: resistance subtracts, weakness adds (case-insensitive type match)", () => {
    assert.equal(applyDamageModifiers(10, "fire", { resistances: [{ damageType: "Fire", value: 3 }] }), 7);
    assert.equal(applyDamageModifiers(10, "fire", { weaknesses: [{ damageType: "fire", value: 5 }] }), 15);
});

test("applyDamageModifiers: weakness is applied before resistance, then clamped at 0", () => {
    //10 + 5 weakness - 3 resistance = 12
    assert.equal(applyDamageModifiers(10, "fire", {
        weaknesses: [{ damageType: "fire", value: 5 }],
        resistances: [{ damageType: "fire", value: 3 }],
    }), 12);
    //resistance exceeding damage clamps to 0, never negative
    assert.equal(applyDamageModifiers(2, "fire", { resistances: [{ damageType: "fire", value: 5 }] }), 0);
});

test("applyDamageModifiers: immunity zeroes the damage and beats resistance/weakness", () => {
    assert.equal(applyDamageModifiers(50, "fire", { immunities: ["fire"], weaknesses: [{ damageType: "fire", value: 10 }] }), 0);
});

test("applyDamageModifiers: no-op for zero/negative input or missing damage type", () => {
    assert.equal(applyDamageModifiers(0, "fire", { weaknesses: [{ damageType: "fire", value: 5 }] }), 0);
    assert.equal(applyDamageModifiers(10, undefined, { resistances: [{ damageType: "fire", value: 5 }] }), 10);
});

test("applyDamageModifiers: immunity to precision stops a precision instance whatever its type", () => {
    //Sneak attack, the precision hunter's edge and Precise Strike all carry the physical type of
    //the weapon, so matching on the type alone would let every one of them through
    const immune = { immunities: ["precision"] };
    assert.equal(applyDamageModifiers(12, "piercing", immune, "precision"), 0);
    //Only the precision instance is stopped; the weapon's own damage still lands
    assert.equal(applyDamageModifiers(12, "piercing", immune), 12);
    //And a creature with no such immunity takes it in full
    assert.equal(applyDamageModifiers(12, "piercing", {}, "precision"), 12);
});

test("applyDamageModifiers: a category immunity is not softened by a resistance to the type", () => {
    //Categories are ignored outright rather than resisted, so there is nothing left to reduce
    const char = { immunities: ["precision"], weaknesses: [{ damageType: "piercing", value: 10 }] };
    assert.equal(applyDamageModifiers(12, "piercing", char, "precision"), 0);
});

test("getDamageModInfo: reports the modifier entries that were applied", () => {
    assert.deepEqual(getDamageModInfo(50, "fire", { immunities: ["fire"] }), [{ kind: "immunity", delta: -50 }]);
    const info = getDamageModInfo(10, "fire", { resistances: [{ damageType: "fire", value: 3 }] });
    assert.deepEqual(info, [{ kind: "resistance", value: 3, delta: -3 }]);
    //resistance delta never exceeds the incoming damage
    assert.deepEqual(getDamageModInfo(2, "fire", { resistances: [{ damageType: "fire", value: 5 }] }), [{ kind: "resistance", value: 5, delta: -2 }]);
    //A category immunity reads as an immunity in the damage chip, same as a type one
    assert.deepEqual(getDamageModInfo(8, "piercing", { immunities: ["precision"] }, "precision"), [{ kind: "immunity", delta: -8 }]);
});

//--- conditionResolution: add/remove, stacking, hierarchy, immunity ---

const charWith = (effects = []) => ({ id: 1, effects, immunities: [], stats: { currentHealth: 50 } });

test("conditionResolution: adds a new condition with its level", () => {
    const [out] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 2 });
    const eff = out.effects.find(e => e.slug === "frightened");
    assert.ok(eff, "frightened should be added");
    assert.equal(eff.value, 2);
});

test("conditionResolution: the fields an action pins to a condition survive onto the stored effect", () => {
    const [out] = conditionResolution([charWith()], {
        type: "addCondition", condition: "hidden", endsOnObviousAction: true, against: "opponent",
    }, { opponentId: 7 });
    const eff = out.effects.find(e => e.slug === "hidden");
    assert.equal(eff.endsOnObviousAction, true, "the frontend reads this back off the stored effect");
    assert.deepEqual(eff.against, [7]);
});

test("conditionResolution: reapplying a condition keeps the higher level", () => {
    const start = charWith([{ slug: "frightened", value: 3, duration: { type: "decrement" } }]);
    const [out] = conditionResolution([start], { type: "addCondition", condition: "frightened", adjustBy: 1 });
    assert.equal(out.effects.find(e => e.slug === "frightened").value, 3);
});

test("conditionResolution: restrained supersedes and removes grabbed", () => {
    const start = charWith([{ slug: "grabbed", value: 1, duration: { type: "manual" } }]);
    const [out] = conditionResolution([start], { type: "addCondition", condition: "restrained", adjustBy: 1 });
    assert.ok(out.effects.some(e => e.slug === "restrained"));
    assert.ok(!out.effects.some(e => e.slug === "grabbed"), "grabbed should be cleared by restrained");
});

test("conditionResolution: a condition covered by a more severe one is not added", () => {
    const start = charWith([{ slug: "restrained", value: 1, duration: { type: "manual" } }]);
    const [out] = conditionResolution([start], { type: "addCondition", condition: "grabbed", adjustBy: 1 });
    assert.ok(!out.effects.some(e => e.slug === "grabbed"), "grabbed is redundant while restrained");
});

test("conditionResolution: trait immunity (fear) blocks frightened", () => {
    const start = { ...charWith(), immunities: ["fear"] };
    const [out] = conditionResolution([start], { type: "addCondition", condition: "frightened", adjustBy: 2 });
    assert.ok(!out.effects.some(e => e.slug === "frightened"), "fear immunity should block frightened");
});

test("conditionResolution: a condition applied by a spell records what it defends itself with", () => {
    //Counteracting reads these off the condition; without them a dispel has nothing to weigh
    const provenance = { actor: { id: 9, name: "Caster", side: "hero" }, round: 2, castRank: 4, casterDC: 27 };
    const [out] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 2 }, provenance);
    assert.deepEqual(out.effects.find(e => e.slug === "frightened").counteract, { rank: 4, dc: 27 });
});

test("conditionResolution: a condition applied by anything else records nothing to counteract against", () => {
    //A hand application has no rank, and inventing one would make a dispel land or fail for no reason
    const [out] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 2 });
    assert.equal(out.effects.find(e => e.slug === "frightened").counteract, undefined);
});

test("conditionResolution: turn-based durations record whose turn they end on", () => {
    const provenance = { actor: { id: 9, name: "Caster", side: "hero" }, round: 3 };
    const effect = { type: "addCondition", condition: "frightened", adjustBy: 1, duration: { type: "sustained" } };
    const [out] = conditionResolution([charWith()], effect, provenance);
    const { duration } = out.effects.find(e => e.slug === "frightened");
    assert.equal(duration.actorId, 9);
    assert.equal(duration.actorName, "Caster");
    assert.equal(duration.appliedRound, 3);
});

test("conditionResolution: removeCondition strips the effect", () => {
    const start = charWith([{ slug: "frightened", value: 2, duration: { type: "decrement" } }]);
    const [out] = conditionResolution([start], { type: "removeCondition", condition: "frightened" });
    assert.ok(!out.effects.some(e => e.slug === "frightened"));
});

//--- conditionResolution: provenance stamped on applied conditions ---

const provenance = {
    actor: { id: "wizard-1", name: "Ezren", side: "hero" },
    round: 2,
    actionName: "Fear",
};

test("conditionResolution: stamps applier, round and action on a new condition", () => {
    const [out] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 2 }, provenance);
    const src = out.effects.find(e => e.slug === "frightened").source;
    assert.deepEqual(src.appliedBy, { id: "wizard-1", name: "Ezren", side: "hero" });
    assert.equal(src.appliedRound, 2);
    assert.equal(src.appliedByAction, "Fear");
    assert.ok(src.instanceId, "an instance id should be generated");
});

test("conditionResolution: a condition applied with no provenance still gets an instance id", () => {
    const [out] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 1 });
    const src = out.effects.find(e => e.slug === "frightened").source;
    assert.ok(src.instanceId);
    assert.equal(src.appliedBy, null);
    assert.equal(src.appliedRound, null);
});

test("conditionResolution: two applications of the same condition get distinct instance ids", () => {
    const [a] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 1 }, provenance);
    const [b] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 1 }, provenance);
    assert.notEqual(
        a.effects.find(e => e.slug === "frightened").source.instanceId,
        b.effects.find(e => e.slug === "frightened").source.instanceId,
    );
});

test("conditionResolution: raising the level hands the instance to the new applier", () => {
    const [first] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 1 }, provenance);
    const second = { actor: { id: "bard-1", name: "Lem", side: "hero" }, round: 3, actionName: "Bon Mot" };
    const [out] = conditionResolution([first], { type: "addCondition", condition: "frightened", adjustBy: 3 }, second);
    const src = out.effects.find(e => e.slug === "frightened").source;
    assert.equal(out.effects.find(e => e.slug === "frightened").value, 3);
    assert.equal(src.appliedBy.name, "Lem", "the higher value is the one doing the work, so credit moves");
    assert.equal(src.appliedRound, 3);
});

test("conditionResolution: an equal or lower reapplication leaves credit with the standing value", () => {
    const [first] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 3 }, provenance);
    const firstId = first.effects.find(e => e.slug === "frightened").source.instanceId;
    const second = { actor: { id: "bard-1", name: "Lem", side: "hero" }, round: 3, actionName: "Bon Mot" };
    const [out] = conditionResolution([first], { type: "addCondition", condition: "frightened", adjustBy: 1 }, second);
    const src = out.effects.find(e => e.slug === "frightened").source;
    assert.equal(src.appliedBy.name, "Ezren");
    assert.equal(src.instanceId, firstId, "the instance is unchanged, only the duration refreshes");
});

//--- tempHPAbsorbed: the amount a temp HP pool keeps off real HP ---

test("tempHPAbsorbed: reports only what the pool could soak, never more than the damage", () => {
    assert.equal(tempHPAbsorbed({ tempHP: 10, currentHealth: 50 }, 4), 4);
    assert.equal(tempHPAbsorbed({ tempHP: 3, currentHealth: 50 }, 12), 3);
    assert.equal(tempHPAbsorbed({ currentHealth: 50 }, 12), 0);
});

test("tempHPAbsorbed: agrees with what applyDamageToPools actually took off the pool", () => {
    const stats = { tempHP: 7, currentHealth: 50 };
    [0, 3, 7, 20].forEach(dmg => {
        const after = applyDamageToPools(stats, dmg);
        assert.equal(tempHPAbsorbed(stats, dmg), stats.tempHP - after.tempHP);
    });
});

test("tempHPAbsorbed: shrugs off missing or negative input", () => {
    assert.equal(tempHPAbsorbed(null, 5), 0);
    assert.equal(tempHPAbsorbed({ tempHP: 5 }, -3), 0);
});

//--- createDamageBudget: resistance is spent once per damage instance, not once per effect ---

test("createDamageBudget: effects of one type in one instance share a single resistance", () => {
    const char = { resistances: [{ damageType: "slashing", value: 5 }] };
    const budget = createDamageBudget(char);
    //A deadly critical: doubled weapon dice, then the trait's own undoubled die, one blow between them
    assert.equal(budget(24, "slashing", null, "criticalSuccess").value, 19);
    assert.equal(budget(6, "slashing", null, "criticalSuccess").value, 6, "the second die pays nothing more");
});

test("createDamageBudget: an effect too small to absorb its share passes the rest on", () => {
    const budget = createDamageBudget({ resistances: [{ damageType: "fire", value: 8 }] });
    assert.equal(budget(3, "fire", null, "hit").value, 0, "3 of the 8 absorbed here");
    assert.equal(budget(10, "fire", null, "hit").value, 5, "and the remaining 5 here");
});

test("createDamageBudget: each damage type and each degree is its own instance", () => {
    const char = { resistances: [{ damageType: "fire", value: 3 }, { damageType: "slashing", value: 3 }] };
    const budget = createDamageBudget(char);
    //A flaming sword deals two instances in one Strike, and each meets its own resistance
    assert.equal(budget(10, "slashing", null, "hit").value, 7);
    assert.equal(budget(10, "fire", null, "hit").value, 7);
    //Avg mode weighs the degrees separately, so a second degree is a second instance
    assert.equal(budget(10, "slashing", null, "criticalSuccess").value, 7);
});

test("createDamageBudget: weakness lands once on the instance, not once per effect", () => {
    const budget = createDamageBudget({ weaknesses: [{ damageType: "cold", value: 5 }] });
    assert.equal(budget(4, "cold", null, "hit").value, 9);
    assert.equal(budget(4, "cold", null, "hit").value, 4, "the second effect is the same blow");
});

test("createDamageBudget: avg mode scales an instance's resistance by the chance of its degree", () => {
    //max(0, c*raw - c*res) is c * max(0, raw - res), so a weighted degree resists exactly
    const budget = createDamageBudget({ resistances: [{ damageType: "fire", value: 10 }] });
    assert.equal(budget(0.25 * 40, "fire", null, "criticalSuccess", 0.25).value, 0.25 * 30);
});

test("createDamageBudget: immunity still beats the whole instance", () => {
    const budget = createDamageBudget({ immunities: ["fire"] });
    const { value, mods } = budget(30, "fire", null, "hit");
    assert.equal(value, 0);
    assert.deepEqual(mods, [{ kind: "immunity", delta: -30 }]);
});
