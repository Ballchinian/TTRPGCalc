import { test } from "node:test";
import assert from "node:assert/strict";
import { formatAction } from "../../../modules/resolveActionHelper/formatAction.js";
import successTable from "../../../utility/successTable.js";
import { exactAvgOfDice } from "../../../utility/diceUtils.js";

/*
    formatAction turns a stored action plus two combatants into the numbers a roll is actually made
    with: which DC is being rolled against, what goes on the roll, and which effects belong to the
    outcome. Everything downstream attributes damage against these figures, so a wrong DC here is a
    wrong answer everywhere.
*/

const actor = (overrides = {}) => ({
    id: "a1",
    name: "Valeros",
    side: "hero",
    mapAttacks: 0,
    stats: {
        attributes: { ac: 18, dc: 24, hp: 40, str: 4, strHit: 14, dexHit: 9 },
        saves: { fortitude: 8, reflex: 7, will: 6 },
        perception: 5,
        skills: { athletics: 12, acrobatics: 6 },
        currentHealth: 40,
        maxHealth: 40,
    },
    ...overrides,
});

const target = (overrides = {}) => ({
    id: "t1",
    name: "Goblin",
    side: "foe",
    stats: {
        attributes: { ac: 22, dc: 20, hp: 60, str: 2, strHit: 10, dexHit: 8 },
        saves: { fortitude: 11, reflex: 9, will: 13 },
        perception: 7,
        skills: { athletics: 8, acrobatics: 10 },
        currentHealth: 60,
        maxHealth: 60,
    },
    ...overrides,
});

const damageEffect = (numRolled = 1, diceRolled = 8, multiplier = 1) => ({
    type: "damage",
    damageType: "slashing",
    number: { numRolled, diceRolled, modifier: 0 },
    multiplier,
});

//A melee weapon Strike: attack trait, rolled against AC
const weapon = (overrides = {}) => ({
    name: "Longsword",
    type: "roll",
    category: "weapon",
    targetType: "single",
    traits: [{ name: "attack" }],
    check: { actorStat: "strHit", targetStat: "ac" },
    outcomes: {
        criticalSuccess: { text: "crit", effects: [damageEffect(1, 8, 2)] },
        success: { text: "hit", effects: [damageEffect(1, 8, 1)] },
        failure: { text: "miss", effects: [] },
        criticalFailure: { text: "miss", effects: [] },
    },
    ...overrides,
});

//A save spell: the target rolls, the actor's spell DC is the number to beat
const saveSpell = (overrides = {}) => ({
    name: "Fireball",
    type: "roll",
    category: "spell",
    targetType: "aoe",
    traits: [],
    check: { actorStat: "dc", targetStat: "reflex", reverseOutcome: true },
    outcomes: {
        criticalSuccess: { text: "none", effects: [{ type: "damage", damageType: "fire", number: { numRolled: 6, diceRolled: 6, modifier: 0 } }] },
        success: { text: "half", effects: [{ type: "damage", damageType: "fire", number: { numRolled: 6, diceRolled: 6, modifier: 0 } }] },
        failure: { text: "full", effects: [{ type: "damage", damageType: "fire", number: { numRolled: 6, diceRolled: 6, modifier: 0 } }] },
        criticalFailure: { text: "double", effects: [{ type: "damage", damageType: "fire", number: { numRolled: 6, diceRolled: 6, modifier: 0 } }] },
    },
    ...overrides,
});

const run = (mode, a, targets, actionData) => formatAction(mode, a, targets, { actionData });
const first = (...args) => run(...args).entries[0];

//--- Which DC is rolled against, and with what ---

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

//--- Finesse and ranged pick the attack stat ---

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

//--- Weapon traits that change the dice ---

//The weapon's own damage on the 1x outcome, ignoring crit-spec and class riders. Avg mode reports
//every outcome's dice at once, so _outcomeKey picks the hit these assertions are written against.
const weaponDmg = (entry) => entry.effects.filter(e =>
    e.type === "damage" && !e._critSpec && !e._classRider && (e._outcomeKey ?? "success") === "success");
//formatAction resolves one outcome per mode; avg reports every outcome under outcomeEffects
const critEffects = (mode, a, targets, action) =>
    first(mode, a, targets, action).outcomeEffects.criticalSuccess.effects;

test("formatAction: deadly adds its die to a critical hit, outside the doubling", () => {
    const pick = weapon({ name: "Pick", traits: [{ name: "attack" }, { name: "deadly", data: { die: "d10" } }] });
    const onCrit = critEffects("avg", actor(), [target()], pick);
    const deadly = onCrit.find(e => e.number.diceRolled === 10);
    assert.deepEqual(deadly.number, { numRolled: 1, diceRolled: 10, modifier: 0 }, "one die, and no Strength on it");
    assert.equal(deadly.multiplier, 1, "rolled after the doubling, so it is not doubled");
    //The weapon's own die is untouched and still doubles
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
    //A hit that is not critical keeps the weapon's listed die
    assert.equal(weaponDmg(first("avg", actor(), [target()], kukri))[0].number.diceRolled, 8);
});

test("formatAction: fatal upgrades the striking rune's dice and still adds only one of its own", () => {
    const critAt = (striking) => critEffects("avg", actor(), [target()],
        weapon({ name: "Kukri", striking, traits: [{ name: "attack" }, { name: "fatal", data: { die: "d10" } }] }));
    //1d8 plus a striking rune is 2d8, which crits as 2d10 doubled with one undoubled d10 beside it
    assert.equal(critAt(1).find(e => !e._critBonusDie).number.numRolled, 2);
    assert.equal(critAt(1).find(e => e._critBonusDie).number.numRolled, 1);
    //A major striking rune moves the weapon's own dice and never fatal's
    assert.equal(critAt(3).find(e => !e._critBonusDie).number.numRolled, 4);
    assert.equal(critAt(3).find(e => e._critBonusDie).number.numRolled, 1, "fatal adds one die at every rune");
});

test("formatAction: two-hand uses the larger die only on a Strike made with two hands", () => {
    //One weapon entry, swung either way: the grip is the attacker's answer at confirm time
    const bastardSword = (grip) => weapon({ name: "Bastard Sword", traits: [{ name: "attack" }, { name: "two-hand", data: { die: "d12" } }], grip });
    assert.equal(weaponDmg(first("avg", actor(), [target()], bastardSword("two")))[0].number.diceRolled, 12);
    assert.equal(weaponDmg(first("avg", actor(), [target()], bastardSword("one")))[0].number.diceRolled, 8);
    //With no grip chosen at all, the die the weapon is written with stands
    assert.equal(weaponDmg(first("avg", actor(), [target()], bastardSword(undefined)))[0].number.diceRolled, 8);
});

test("formatAction: a weapon saved with its grip on it still swings the way it used to", () => {
    //Weapons built before the prompt existed carry data.wielded, and their numbers must not move
    const stored = weapon({ name: "Bastard Sword", traits: [{ name: "attack" }, { name: "two-hand", data: { die: "d12", wielded: "Two hands" } }] });
    assert.equal(weaponDmg(first("avg", actor(), [target()], stored))[0].number.diceRolled, 12);
    //And a grip chosen for this Strike still overrides it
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
    //One hand fires it without the fatal die, so the crit is just the doubled weapon damage
    assert.equal(critEffects("avg", actor(), [target()], pistol("one"))[0].number.diceRolled, 8);
});

test("formatAction: forceful builds damage across the Strikes of a turn", () => {
    const forceful = weapon({ name: "Falchion", traits: [{ name: "attack" }, { name: "forceful" }] });
    const modifierAt = (mapAttacks) => weaponDmg(first("avg", actor({ mapAttacks }), [target()], forceful))[0].number.modifier;
    //Strength +4 throughout: the opening swing gets nothing, then +1 per die, then +2 per die
    assert.equal(modifierAt(0), 4);
    assert.equal(modifierAt(1), 5);
    assert.equal(modifierAt(2), 6);
});

test("formatAction: jousting adds its die only when the Strike followed some movement", () => {
    const lance = (movedBeforeStrike) => weapon({
        name: "Lance", traits: [{ name: "attack" }, { name: "jousting", data: { die: "d6" } }], movedBeforeStrike,
    });
    //Nothing here has a position, so the movement is the attacker's answer at confirm time
    assert.equal(weaponDmg(first("avg", actor(), [target()], lance(false))).length, 1);
    const moved = weaponDmg(first("avg", actor(), [target()], lance(true)));
    const joust = moved.find(e => e.number.diceRolled === 6);
    assert.deepEqual(joust.number, { numRolled: 1, diceRolled: 6, modifier: 0 }, "one die, and no Strength on it");
    assert.equal(joust.damageType, "slashing", "the weapon's own type, not a second one");
});

test("formatAction: the jousting die doubles on a critical, like the rest of the damage", () => {
    const lance = weapon({ name: "Lance", traits: [{ name: "attack" }, { name: "jousting", data: { die: "d6" } }], movedBeforeStrike: true });
    const joust = critEffects("avg", actor(), [target()], lance).find(e => e.number.diceRolled === 6);
    //multiplier is left unset so the outcome table applies: 2x on a crit, 0 on a miss
    assert.equal(joust.multiplier, undefined);
    assert.deepEqual(first("avg", actor(), [target()], lance).outcomeEffects.failure.effects, []);
});

test("formatAction: forceful counts the striking rune's dice in its bonus", () => {
    const forceful = weapon({ name: "Falchion", striking: 2, traits: [{ name: "attack" }, { name: "forceful" }] });
    //3 dice with a greater striking rune, so the second Strike adds 3 on top of Strength +4
    assert.equal(weaponDmg(first("avg", actor({ mapAttacks: 1 }), [target()], forceful))[0].number.modifier, 7);
});

//--- An attack roll a condition has changed ---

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

//--- The multiple attack penalty ---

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

//--- Runes and the Strength modifier ---

test("formatAction: a potency rune adds to the attack roll and says so in the breakdown", () => {
    const entry = first("avg", actor(), [target()], weapon({ potency: 2 }));
    assert.equal(entry.rollModifier.value, 16);
    assert.deepEqual(
        entry.rollModifier.breakdown.find(b => b.source === "Potency rune"),
        { source: "Potency rune", valueChange: 2 },
    );
});

test("formatAction: a potency rune on a spell is ignored", () => {
    //Potency is a weapon rune; a spell carrying the field must not quietly gain an attack bonus
    const entry = first("avg", actor(), [target()], saveSpell({ potency: 3 }));
    assert.equal(entry.targetDC.value, 24);
    assert.ok(!entry.rollModifier.breakdown.some(b => b.source === "Potency rune"));
});

test("formatAction: a melee weapon adds the actor's Strength modifier to its damage", () => {
    const entry = first("avg", actor(), [target()], weapon());
    const dmg = entry.effects.find(e => e.type === "damage");
    assert.equal(dmg.number.modifier, 4, "Strength +4 on a 1d8 sword");
    assert.equal(dmg.number.numRolled, 1);
});

test("formatAction: a ranged weapon gets no ability modifier to damage", () => {
    const bow = weapon({ traits: [{ name: "attack" }, { name: "ranged" }] });
    const dmg = first("avg", actor(), [target()], bow).effects.find(e => e.type === "damage");
    assert.equal(dmg.number.modifier, 0);
});

test("formatAction: a thrown weapon adds Strength to damage even though the Strike is ranged", () => {
    const dagger = weapon({ name: "Dagger", traits: [{ name: "attack" }, { name: "ranged" }, { name: "thrown" }] });
    assert.equal(first("avg", actor(), [target()], dagger).effects.find(e => e.type === "damage").number.modifier, 4);
});

test("formatAction: propulsive adds half a positive Strength modifier and all of a negative one", () => {
    const sling = weapon({ name: "Sling", group: "sling", traits: [{ name: "attack" }, { name: "propulsive" }] });
    assert.equal(first("avg", actor(), [target()], sling).effects.find(e => e.type === "damage").number.modifier, 2);
    const weak = actor();
    weak.stats.attributes.str = -3;
    assert.equal(first("avg", weak, [target()], sling).effects.find(e => e.type === "damage").number.modifier, -3);
});

test("formatAction: a melee weapon leaves its persistent rider without the Strength modifier", () => {
    //PF2e adds no ability modifier to persistent damage, and the condition would burn at the
    //inflated value every round of its duration
    const flamingBlade = weapon({
        outcomes: {
            ...weapon().outcomes,
            success: {
                text: "hit",
                effects: [
                    damageEffect(1, 8, 1),
                    { type: "damage", damageType: "fire", category: "persistent", number: { numRolled: 1, diceRolled: 6, modifier: 0 } },
                ],
            },
        },
    });
    const effects = first("avg", actor(), [target()], flamingBlade).effects;
    assert.equal(effects.find(e => e.damageType === "slashing").number.modifier, 4);
    assert.equal(effects.find(e => e.category === "persistent").number.modifier, 0, "1d6 persistent, not 1d6+4");
});

test("formatAction: a striking rune adds weapon dice without touching the modifier", () => {
    const dmg = first("avg", actor(), [target()], weapon({ striking: 1 })).effects.find(e => e.type === "damage");
    assert.equal(dmg.number.numRolled, 2, "1d8 becomes 2d8");
    assert.equal(dmg.number.diceRolled, 8);
    assert.equal(dmg.number.modifier, 4, "Strength still applies once");

    const greater = first("avg", actor(), [target()], weapon({ striking: 2 })).effects.find(e => e.type === "damage");
    assert.equal(greater.number.numRolled, 3);
});

test("formatAction: a spell gets neither striking dice nor a Strength modifier", () => {
    const entry = first("avg", actor(), [target()], saveSpell({ striking: 2 }));
    const dmg = entry.effects.find(e => e.type === "damage");
    assert.equal(dmg.number.numRolled, 6);
    assert.equal(dmg.number.modifier, 0);
});

test("formatAction: the elemental damage trait appends its own die to every outcome", () => {
    const flaming = weapon({
        traits: [{ name: "attack" }, { name: "elementalDamage", data: { element: "fire", diceRolled: "1d6" } }],
    });
    const entry = first("avg", actor(), [target()], flaming);
    const fire = entry.outcomeEffects.criticalSuccess.effects.find(e => e.damageType === "fire");
    assert.deepEqual(fire.number, { numRolled: 1, diceRolled: 6, modifier: 0 });
    //Left without a multiplier on purpose, so the outcome table governs it
    assert.equal(fire.multiplier, undefined);
    assert.ok(entry.outcomeEffects.failure.effects.some(e => e.damageType === "fire"));
});

//--- What each dice mode returns ---

test("formatAction: avg mode reports the outcome odds and an expected multiplier", () => {
    const entry = first("avg", actor(), [target()], weapon());
    //DC 22 against +14 needs an 8, so faces 8-17 hit and 18-20 beat it by 10
    assert.equal(entry.chanceOfOutcome.success, 10 / 20);
    assert.equal(entry.chanceOfOutcome.criticalSuccess, 3 / 20);
    assert.equal(entry.chanceOfOutcome.failure, 6 / 20);
    assert.equal(entry.chanceOfOutcome.criticalFailure, 1 / 20, "the natural 1 steps down out of failure");
    assert.equal(entry.totalAvgMultiplier, entry.chanceOfOutcome.success + entry.chanceOfOutcome.criticalSuccess * 2);
    assert.equal(entry.diceResult, undefined, "avg mode rolls nothing");
});

test("formatAction: avg mode weighs each outcome's own damage by how likely it is", () => {
    /*
        A weapon whose degrees are the same dice at 1x and 2x still comes back to the expected
        multiplier, which is all the older baseline-times-multiplier reading ever needed to be right
        about. Each effect now names the degree it belongs to and carries that degree's chance.
    */
    const entry = first("avg", actor(), [target()], weapon());
    const dmg = entry.effects.filter(e => e.type === "damage");
    const weighted = dmg.reduce((sum, e) => sum + e.avgMultiplier, 0);
    assert.ok(Math.abs(weighted - entry.totalAvgMultiplier) < 1e-9, "the weights come back to the expected multiplier");
    const onHit = dmg.find(e => e._outcomeKey === "success");
    assert.equal(onHit.multiplier, 1);
    assert.equal(onHit.avgMultiplier, entry.chanceOfOutcome.success);
    const onCrit = dmg.find(e => e._outcomeKey === "criticalSuccess");
    assert.equal(onCrit.avgMultiplier, entry.chanceOfOutcome.criticalSuccess * 2);
});

test("formatAction: avg mode counts a die only a critical rolls", () => {
    //deadly's die lives on criticalSuccess alone, and the baseline-outcome reading never saw it
    const plain = weapon({ name: "Sword" });
    const pick = weapon({ name: "Pick", traits: [{ name: "attack" }, { name: "deadly", data: { die: "d10" } }] });
    const expected = (action) => first("avg", actor(), [target()], action).effects
        .filter(e => e.type === "damage")
        .reduce((sum, e) => sum + exactAvgOfDice(e.number, e.avgMultiplier), 0);
    const crit = first("avg", actor(), [target()], pick).chanceOfOutcome.criticalSuccess;
    //The deadly die is 1d10 on a critical and nothing anywhere else
    assert.ok(Math.abs((expected(pick) - expected(plain)) - crit * 5.5) < 1e-9);
});

test("formatAction: avg mode takes conditions from the most likely outcome, not the baseline", () => {
    /*
        A 5% chance of success should not apply its conditions every time. Damage still scales off
        the baseline, so the two halves of the effects list come from different outcomes.
    */
    const module = weapon({
        outcomes: {
            criticalSuccess: { text: "", effects: [damageEffect(1, 8, 2)] },
            success: { text: "", effects: [damageEffect(1, 8, 1), { type: "addCondition", condition: "frightened", adjustBy: 1 }] },
            failure: { text: "", effects: [{ type: "addCondition", condition: "clumsy", adjustBy: 2 }] },
            criticalFailure: { text: "", effects: [] },
        },
    });
    //AC 29 against +14 puts 9 of the 20 faces in the failure band, more than any other outcome
    const tough = target();
    tough.stats.attributes.ac = 29;
    const entry = first("avg", actor(), [tough], module);
    assert.equal(entry.mostLikelyKey, "failure");
    const conditions = entry.effects.filter(e => e.type === "addCondition").map(e => e.condition);
    assert.deepEqual(conditions, ["clumsy"], "the success condition must not apply");
    assert.ok(entry.effects.some(e => e.type === "damage"), "damage still comes from the baseline outcome");
});

test("formatAction: luck mode rolls a die and reads its outcome off the same table as everything else", () => {
    const realRandom = Math.random;
    try {
        //0.7 * 20 = 14, floored and shifted to a face of 15
        Math.random = () => 0.7;
        const entry = first("luck", actor(), [target()], weapon());
        assert.equal(entry.diceResult, 15);
        assert.equal(entry.outcomeKey, successTable(22, 14, 15));
        assert.equal(entry.outcomeKey, "success");
        //The applied effects are that outcome's, with the multiplier resolved
        assert.equal(entry.effects.find(e => e.type === "damage").multiplier, 1);
    } finally {
        Math.random = realRandom;
    }
});

test("formatAction: luck mode still reports the expected damage, so a roll can be read against it", () => {
    const realRandom = Math.random;
    try {
        Math.random = () => 0.95;
        const entry = first("luck", actor(), [target()], weapon());
        assert.equal(entry.diceResult, 20);
        assert.equal(entry.outcomeKey, "criticalSuccess");
        //1d8+4 averages 8.5, times the expected multiplier of the roll. Rounded once at the end now:
        //the old reading floored the dice before the multiplier and came back a point light.
        assert.equal(entry.avgDamage, Math.round(8.5 * entry.totalAvgMultiplier));
    } finally {
        Math.random = realRandom;
    }
});

test("formatAction: luck mode always rolls inside 1 to 20", () => {
    for (let i = 0; i < 300; i++) {
        const { diceResult } = first("luck", actor(), [target()], weapon());
        assert.ok(diceResult >= 1 && diceResult <= 20, `rolled ${diceResult}`);
    }
});

test("formatAction: choose mode precomputes the damage of every outcome", () => {
    const entry = first("choose", actor(), [target()], saveSpell());
    assert.equal(entry.isChooseMode, true);
    assert.deepEqual(entry.effects, [], "nothing is applied until an outcome is picked");
    const value = key => entry.resolvedOutcomes[key].find(e => e.type === "damage").resolvedValue;
    //6d6 averages 21, and a basic save reads from the target's point of view
    assert.equal(value("failure"), 21);
    assert.equal(value("success"), 10, "half, floored");
    assert.equal(value("criticalFailure"), 42);
    assert.equal(value("criticalSuccess"), 0);
});

test("formatAction: choose mode leaves persistent damage at zero, since the condition carries it", () => {
    const persistentSpell = saveSpell({
        outcomes: {
            ...saveSpell().outcomes,
            failure: { text: "", effects: [{ type: "damage", damageType: "fire", category: "persistent", number: { numRolled: 2, diceRolled: 6, modifier: 0 } }] },
        },
    });
    const entry = first("choose", actor(), [target()], persistentSpell);
    assert.equal(entry.resolvedOutcomes.failure[0].resolvedValue, 0);
});

test("formatAction: every mode reports the full outcome table for the log", () => {
    ["avg", "luck", "choose"].forEach(mode => {
        const entry = first(mode, actor(), [target()], weapon());
        assert.deepEqual(
            Object.keys(entry.outcomeEffects).sort(),
            ["criticalFailure", "criticalSuccess", "failure", "success"],
            `${mode} mode dropped an outcome`,
        );
        assert.ok(entry.chanceOfOutcome, `${mode} mode reported no odds`);
    });
});

//--- Automatic actions ---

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
