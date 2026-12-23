import { formatAction } from "../../../../modules/resolveActionHelper/formatAction.js";

/*
    formatAction turns a stored action plus two combatants into the numbers a roll is actually made
    with: which DC is being rolled against, what goes on the roll, and which effects belong to the
    outcome. Everything downstream attributes damage against these figures, so a wrong DC here is a
    wrong answer everywhere.
*/

export const actor = (overrides = {}) => ({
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

export const target = (overrides = {}) => ({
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

export const damageEffect = (numRolled = 1, diceRolled = 8, multiplier = 1) => ({
    type: "damage",
    damageType: "slashing",
    number: { numRolled, diceRolled, modifier: 0 },
    multiplier,
});

//A melee weapon Strike: attack trait, rolled against AC
export const weapon = (overrides = {}) => ({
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
export const saveSpell = (overrides = {}) => ({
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

export const run = (mode, a, targets, actionData) => formatAction(mode, a, targets, { actionData });
export const first = (...args) => run(...args).entries[0];
