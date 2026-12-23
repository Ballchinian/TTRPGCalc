import { test } from "node:test";
import assert from "node:assert/strict";
import { actor, target, weapon, first } from "./fixtures.js";

//Avg mode reports every outcome's dice at once, so _outcomeKey picks the hit
const weaponDmg = (entry) => entry.effects.filter(e =>
    e.type === "damage" && !e._critSpec && !e._classRider && (e._outcomeKey ?? "success") === "success");
const critEffects = (mode, a, targets, action) =>
    first(mode, a, targets, action).outcomeEffects.criticalSuccess.effects;

test("formatAction: deadly adds its die to a critical hit, outside the doubling", () => {
    const pick = weapon({ name: "Pick", traits: [{ name: "attack" }, { name: "deadly", data: { die: "d10" } }] });
    const onCrit = critEffects("avg", actor(), [target()], pick);
    const deadly = onCrit.find(e => e.number.diceRolled === 10);
    assert.deepEqual(deadly.number, { numRolled: 1, diceRolled: 10, modifier: 0 }, "one die, and no Strength on it");
    assert.equal(deadly.multiplier, 1, "rolled after the doubling, so it is not doubled");
    assert.equal(onCrit.find(e => e.number.diceRolled === 8).multiplier, 2);
});

test("formatAction: deadly grows with a greater or major striking rune, not a plain one", () => {
    const deadlyDice = (striking) => {
        const pick = weapon({ name: "Pick", striking, traits: [{ name: "attack" }, { name: "deadly", data: { die: "d10" } }] });
        return critEffects("avg", actor(), [target()], pick).find(e => e.number.diceRolled === 10).number.numRolled;
    };
    assert.equal(deadlyDice(0), 1);
    assert.equal(deadlyDice(1), 1, "a plain striking rune leaves it at one die");
    assert.equal(deadlyDice(2), 2);
    assert.equal(deadlyDice(3), 3);
});

test("formatAction: deadly leaves a miss alone", () => {
    const pick = weapon({ name: "Pick", traits: [{ name: "attack" }, { name: "deadly", data: { die: "d10" } }] });
    assert.deepEqual(first("avg", actor(), [target()], pick).outcomeEffects.failure.effects, []);
});

test("formatAction: fatal swaps the damage die on a critical hit and adds one more, outside the doubling", () => {
    const kukri = weapon({ name: "Kukri", traits: [{ name: "attack" }, { name: "fatal", data: { die: "d12" } }] });
    const onCrit = critEffects("avg", actor(), [target()], kukri);
    const own = onCrit.find(e => !e._critBonusDie);
    const extra = onCrit.find(e => e._critBonusDie);
    assert.deepEqual(own.number, { numRolled: 1, diceRolled: 12, modifier: 4 }, "1d8 becomes 1d12, Strength intact");
    assert.equal(own.multiplier, 2, "the weapon's own dice are what doubles");
    assert.deepEqual(extra.number, { numRolled: 1, diceRolled: 12, modifier: 0 }, "one more die, and no Strength on it");
    assert.equal(extra.multiplier, 1, "rolled after the doubling, so it is not doubled");
    assert.equal(weaponDmg(first("avg", actor(), [target()], kukri))[0].number.diceRolled, 8);
});

test("formatAction: fatal upgrades the striking rune's dice and still adds only one of its own", () => {
    const critAt = (striking) => critEffects("avg", actor(), [target()],
        weapon({ name: "Kukri", striking, traits: [{ name: "attack" }, { name: "fatal", data: { die: "d10" } }] }));
    assert.equal(critAt(1).find(e => !e._critBonusDie).number.numRolled, 2);
    assert.equal(critAt(1).find(e => e._critBonusDie).number.numRolled, 1);
    assert.equal(critAt(3).find(e => !e._critBonusDie).number.numRolled, 4);
    assert.equal(critAt(3).find(e => e._critBonusDie).number.numRolled, 1, "fatal adds one die at every rune");
});

test("formatAction: two-hand uses the larger die only on a Strike made with two hands", () => {
    const bastardSword = (grip) => weapon({ name: "Bastard Sword", traits: [{ name: "attack" }, { name: "two-hand", data: { die: "d12" } }], grip });
    assert.equal(weaponDmg(first("avg", actor(), [target()], bastardSword("two")))[0].number.diceRolled, 12);
    assert.equal(weaponDmg(first("avg", actor(), [target()], bastardSword("one")))[0].number.diceRolled, 8);
    assert.equal(weaponDmg(first("avg", actor(), [target()], bastardSword(undefined)))[0].number.diceRolled, 8);
});

test("formatAction: a weapon saved with its grip on it still swings the way it used to", () => {
    const stored = weapon({ name: "Bastard Sword", traits: [{ name: "attack" }, { name: "two-hand", data: { die: "d12", wielded: "Two hands" } }] });
    assert.equal(weaponDmg(first("avg", actor(), [target()], stored))[0].number.diceRolled, 12);
    assert.equal(weaponDmg(first("avg", actor(), [target()], { ...stored, grip: "one" }))[0].number.diceRolled, 8);
});

test("formatAction: fatal-aim is fatal in two hands and nothing in one", () => {
    const pistol = (grip) => weapon({
        name: "Dwarven Scattergun", group: "firearm",
        traits: [{ name: "attack" }, { name: "ranged" }, { name: "fatal-aim", data: { die: "d10" } }], grip,
    });
    const onCrit = critEffects("avg", actor(), [target()], pistol("two"));
    assert.deepEqual(onCrit.find(e => !e._critBonusDie).number, { numRolled: 1, diceRolled: 10, modifier: 0 }, "1d8 becomes 1d10, and no Strength on a ranged Strike");
    assert.equal(onCrit.find(e => e._critBonusDie).number.diceRolled, 10, "and fatal's own die comes with it");
    assert.equal(critEffects("avg", actor(), [target()], pistol("one"))[0].number.diceRolled, 8);
});

test("formatAction: forceful builds damage across the Strikes of a turn", () => {
    const forceful = weapon({ name: "Falchion", traits: [{ name: "attack" }, { name: "forceful" }] });
    const modifierAt = (mapAttacks) => weaponDmg(first("avg", actor({ mapAttacks }), [target()], forceful))[0].number.modifier;
    //PF2e: forceful adds 1 per die on the second Strike and 2 per die on the third, on top of Strength 4
    assert.equal(modifierAt(0), 4);
    assert.equal(modifierAt(1), 5);
    assert.equal(modifierAt(2), 6);
});

test("formatAction: jousting adds its die only when the Strike followed some movement", () => {
    const lance = (movedBeforeStrike) => weapon({
        name: "Lance", traits: [{ name: "attack" }, { name: "jousting", data: { die: "d6" } }], movedBeforeStrike,
    });
    assert.equal(weaponDmg(first("avg", actor(), [target()], lance(false))).length, 1);
    const moved = weaponDmg(first("avg", actor(), [target()], lance(true)));
    const joust = moved.find(e => e.number.diceRolled === 6);
    assert.deepEqual(joust.number, { numRolled: 1, diceRolled: 6, modifier: 0 }, "one die, and no Strength on it");
    assert.equal(joust.damageType, "slashing", "the weapon's own type, not a second one");
});

test("formatAction: the jousting die doubles on a critical, like the rest of the damage", () => {
    const lance = weapon({ name: "Lance", traits: [{ name: "attack" }, { name: "jousting", data: { die: "d6" } }], movedBeforeStrike: true });
    const joust = critEffects("avg", actor(), [target()], lance).find(e => e.number.diceRolled === 6);
    assert.equal(joust.multiplier, undefined);
    assert.deepEqual(first("avg", actor(), [target()], lance).outcomeEffects.failure.effects, []);
});

test("formatAction: forceful counts the striking rune's dice in its bonus", () => {
    const forceful = weapon({ name: "Falchion", striking: 2, traits: [{ name: "attack" }, { name: "forceful" }] });
    //A greater striking rune makes it 3 dice, so the second Strike adds 3 to Strength 4
    assert.equal(weaponDmg(first("avg", actor({ mapAttacks: 1 }), [target()], forceful))[0].number.modifier, 7);
});
