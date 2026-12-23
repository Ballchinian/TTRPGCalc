import { resolveActionHelper } from "../../../../modules/resolveActionHelper/resolveActionHelper.ts";

export const actor = (overrides = {}) => ({
    id: "a1",
    name: "Valeros",
    side: "hero",
    mapAttacks: 0,
    effects: [],
    immunities: [],
    resistances: [],
    weaknesses: [],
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
    sourceID: "src-t1",
    name: "Goblin",
    side: "foe",
    effects: [],
    immunities: [],
    resistances: [],
    weaknesses: [],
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

//+14 against AC 22 hits on 50% and criticals on 15%, so 1d8+4 is worth 0.5 x 8.5 + 0.15 x 17 = 6.8
export const strike = (overrides = {}) => ({
    name: "Longsword",
    type: "roll",
    category: "weapon",
    targetType: "single",
    traits: [{ name: "attack" }],
    check: { actorStat: "strHit", targetStat: "ac" },
    outcomes: {
        criticalSuccess: { text: "", effects: [{ type: "damage", damageType: "slashing", number: { numRolled: 1, diceRolled: 8, modifier: 0 }, multiplier: 2 }] },
        success: { text: "", effects: [{ type: "damage", damageType: "slashing", number: { numRolled: 1, diceRolled: 8, modifier: 0 }, multiplier: 1 }] },
        failure: { text: "", effects: [] },
        criticalFailure: { text: "", effects: [] },
    },
    ...overrides,
});

export const resolve = (mode, a, targets, actionData, options = {}) =>
    resolveActionHelper(a, targets, { actionData }, mode, {}, {}, options);

export const hpOf = result => result.updatedTargetCharacters[0].stats.currentHealth;
