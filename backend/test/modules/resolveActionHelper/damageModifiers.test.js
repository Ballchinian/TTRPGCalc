import { test } from "node:test";
import assert from "node:assert/strict";
import { applyDamageModifiers, createDamageBudget } from "../../../modules/resolveActionHelper/damageModifiers.ts";

test("applyDamageModifiers: passes damage through untouched with no modifiers", () => {
    assert.equal(applyDamageModifiers(10, "fire", {}), 10);
});

test("applyDamageModifiers: resistance subtracts, weakness adds (case-insensitive type match)", () => {
    assert.equal(applyDamageModifiers(10, "fire", { resistances: [{ damageType: "Fire", value: 3 }] }), 7);
    assert.equal(applyDamageModifiers(10, "fire", { weaknesses: [{ damageType: "fire", value: 5 }] }), 15);
});

test("applyDamageModifiers: weakness is applied before resistance, then clamped at 0", () => {
    assert.equal(applyDamageModifiers(10, "fire", {
        weaknesses: [{ damageType: "fire", value: 5 }],
        resistances: [{ damageType: "fire", value: 3 }],
    }), 12);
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
    const immune = { immunities: ["precision"] };
    assert.equal(applyDamageModifiers(12, "piercing", immune, "precision"), 0);
    assert.equal(applyDamageModifiers(12, "piercing", immune), 12);
    assert.equal(applyDamageModifiers(12, "piercing", {}, "precision"), 12);
});

test("applyDamageModifiers: a category immunity is not softened by a resistance to the type", () => {
    const char = { immunities: ["precision"], weaknesses: [{ damageType: "piercing", value: 10 }] };
    assert.equal(applyDamageModifiers(12, "piercing", char, "precision"), 0);
});

test("createDamageBudget: effects of one type in one instance share a single resistance", () => {
    const char = { resistances: [{ damageType: "slashing", value: 5 }] };
    const budget = createDamageBudget(char);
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
    assert.equal(budget(10, "slashing", null, "hit").value, 7);
    assert.equal(budget(10, "fire", null, "hit").value, 7);
    assert.equal(budget(10, "slashing", null, "criticalSuccess").value, 7);
});

test("createDamageBudget: weakness lands once on the instance, not once per effect", () => {
    const budget = createDamageBudget({ weaknesses: [{ damageType: "cold", value: 5 }] });
    assert.equal(budget(4, "cold", null, "hit").value, 9);
    assert.equal(budget(4, "cold", null, "hit").value, 4, "the second effect is the same blow");
});

test("createDamageBudget: avg mode scales an instance's resistance by the chance of its degree", () => {
    const budget = createDamageBudget({ resistances: [{ damageType: "fire", value: 10 }] });
    assert.equal(budget(0.25 * 40, "fire", null, "criticalSuccess", 0.25).value, 0.25 * 30);
});

test("createDamageBudget: immunity still beats the whole instance", () => {
    const budget = createDamageBudget({ immunities: ["fire"] });
    const { value, mods } = budget(30, "fire", null, "hit");
    assert.equal(value, 0);
    assert.deepEqual(mods, [{ kind: "immunity", delta: -30 }]);
});

test("createDamageBudget: reports what each defence took off or added", () => {
    const modsFor = (char, amount, type, category) => createDamageBudget(char)(amount, type, category).mods;
    const resistant = value => ({ resistances: [{ damageType: "fire", value }] });
    assert.deepEqual(modsFor({ immunities: ["fire"] }, 50, "fire"), [{ kind: "immunity", delta: -50 }]);
    assert.deepEqual(modsFor(resistant(3), 10, "fire"), [{ kind: "resistance", value: 3, delta: -3 }]);
    assert.deepEqual(modsFor(resistant(5), 2, "fire"), [{ kind: "resistance", value: 5, delta: -2 }]);
    assert.deepEqual(modsFor({ immunities: ["precision"] }, 8, "piercing", "precision"), [{ kind: "immunity", delta: -8 }]);
});
