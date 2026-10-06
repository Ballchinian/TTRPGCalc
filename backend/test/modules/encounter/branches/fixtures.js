/*
    The worked examples the branches plan is written against, built the way a fight builds them. Every
    number toDo.md quotes comes off these, and fixtures.test.js checks each one through today's
    resolver, so a typo here fails there and nowhere downstream. The frontend imports this file by
    relative path.
*/

import { createBattleCharacter } from "../../../../modules/encounter/combatant.js";

const sheet = (name, level, attributes, saves) => ({
    _id: name,
    characterName: name,
    level,
    stats: { attributes, saves, perception: 0, skills: {} },
    resistances: [], weaknesses: [], immunities: [],
    classOption: null,
});

//Spell DC 19, which is the number Fear's save is rolled against
export const mage = () => createBattleCharacter(
    sheet("Mage", 3, { ac: 17, dc: 19, hp: 30, str: 0, strHit: 5, dexHit: 7 }, { fortitude: 5, reflex: 7, will: 9 }),
    "hero", "Mage", { id: "mage" },
);

export const ogre = () => createBattleCharacter(
    sheet("Ogre", 3, { ac: 18, dc: 17, hp: 70, str: 5, strHit: 12, dexHit: 6 }, { fortitude: 11, reflex: 6, will: 8 }),
    "foe", "Ogre", { id: "ogre" },
);

//+12 to hit and Strength 4, so the longsword is 1d8+4
export const fighter = () => createBattleCharacter(
    sheet("Fighter", 3, { ac: 20, dc: 18, hp: 45, str: 4, strHit: 12, dexHit: 7 }, { fortitude: 10, reflex: 7, will: 6 }),
    "hero", "Fighter", { id: "fighter" },
);

const slashing = (multiplier) => ({
    type: "damage", damageType: "slashing", number: { numRolled: 1, diceRolled: 8, modifier: 0 }, multiplier,
});

export const longsword = () => ({
    name: "Longsword",
    category: "weapon",
    type: "roll",
    targetType: "single",
    traits: [{ name: "attack" }],
    check: { actorStat: "strHit", targetStat: "ac" },
    outcomes: {
        criticalSuccess: { effects: [slashing(2)] },
        success: { effects: [slashing(1)] },
        failure: { effects: [] },
        criticalFailure: { effects: [] },
    },
});

const frightened = (value) => ({
    type: "addCondition", condition: "frightened", adjustBy: value, duration: { type: "decrement" }, target: "targetCharacters",
});

//Outcomes are the target's degree, since the target rolls the save
export const fear = () => ({
    name: "Fear",
    category: "spell",
    rank: 1,
    type: "roll",
    targetType: "single",
    traits: [{ name: "emotion" }, { name: "fear" }, { name: "mental" }],
    check: { actorStat: "dc", targetStat: "will" },
    outcomes: {
        criticalSuccess: { effects: [] },
        success: { effects: [frightened(1)] },
        failure: { effects: [frightened(2)] },
        criticalFailure: { effects: [
            frightened(3),
            //Fleeing for 1 round: over at the start of the caster's next turn
            { type: "addCondition", condition: "fleeing", duration: { type: "startOfNextTurn" }, target: "targetCharacters" },
        ] },
    },
});
