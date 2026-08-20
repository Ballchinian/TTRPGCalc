import { test } from "node:test";
import assert from "node:assert/strict";
import { getCritSpecEffect } from "../../data/critSpecDefs.js";

/*
    The critical specialisation effects the backend applies without asking. These are built from the
    stored weapon, before formatAction folds the potency and striking runes into its damage, so a
    factory that wants a rune has to read the rune itself.
*/

const weapon = (overrides = {}) => ({
    name: "Pick", group: "pick", potency: 0, striking: 0,
    outcomes: { success: { effects: [{ type: "damage", damageType: "piercing", number: { numRolled: 1, diceRolled: 6, modifier: 0 } }] } },
    ...overrides,
});

test("getCritSpecEffect: the pick counts the striking rune's dice, not just the listed one", () => {
    //2 damage per weapon damage die: one die on a plain pick, two on a striking one
    assert.equal(getCritSpecEffect("pick", weapon()).number.modifier, 2);
    assert.equal(getCritSpecEffect("pick", weapon({ striking: 1 })).number.modifier, 4);
    assert.equal(getCritSpecEffect("pick", weapon({ striking: 3 })).number.modifier, 8);
});

test("getCritSpecEffect: the pick bonus is not doubled again by the critical multiplier", () => {
    assert.equal(getCritSpecEffect("pick", weapon()).multiplier, 1);
});

test("getCritSpecEffect: bleed specs take the potency rune as their item bonus", () => {
    //Item bonuses do not stack, so the potency rune is the only one the bleed ever gets
    assert.deepEqual(getCritSpecEffect("knife", weapon({ group: "knife", potency: 2 })).number, { numRolled: 1, diceRolled: 6, modifier: 2 });
});

test("getCritSpecEffect: a group resolved by a frontend prompt returns nothing to apply here", () => {
    for (const group of ["axe", "brawling", "flail", "hammer"]) {
        assert.equal(getCritSpecEffect(group, weapon({ group })), null, `${group} should be left to the prompt`);
    }
    assert.equal(getCritSpecEffect("nonsense", weapon()), null);
});

test("getCritSpecEffect: the sword and spear specs end at the start of the attacker's next turn", () => {
    //PF2e reads "until the start of your next turn", which is a turn shorter than endOfNextTurn
    assert.equal(getCritSpecEffect("sword", weapon({ group: "sword" })).duration.type, "startOfNextTurn");
    assert.equal(getCritSpecEffect("spear", weapon({ group: "spear" })).duration.type, "startOfNextTurn");
});
