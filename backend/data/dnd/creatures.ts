import type { StatBlock } from "../../modules/worth/dnd/creature.ts";

const d = (count: number, sides: number) => ({ count, sides });

//Built with the SRD's standard array, a Sage or Soldier background and one ability score improvement
export const HEROES = {
    wizard: {
        name: "Orla the Wizard", level: 5, ac: 15, hp: 32, humanoid: true, attacksPerTurn: 1,
        saves: { str: -1, dex: 2, con: 2, int: 7, wis: 4, cha: 0 },
        weapons: [],
        spells: ["Fire Bolt", "Blindness/Deafness", "Hold Person", "Shatter", "Fireball"],
        casting: { dc: 15, toHit: 7, highestSlot: 3, halfCantrips: true },
    },
    fighter: {
        name: "Garrick the Fighter", level: 5, ac: 17, hp: 49, humanoid: true, attacksPerTurn: 2, critOn: 19,
        saves: { str: 7, dex: 1, con: 6, int: -1, wis: 1, cha: 0 },
        weapons: [
            { name: "Greatsword", reach: "melee", toHit: 7, dice: [d(2, 6)], modifier: 4, graze: 4 },
            { name: "Longbow", reach: "ranged", toHit: 4, dice: [d(1, 8)], modifier: 1 },
        ],
        spells: [], shoveDC: 15,
    },
    cleric: {
        name: "Maren the Cleric", level: 5, ac: 17, hp: 38, humanoid: true, attacksPerTurn: 1,
        saves: { str: 2, dex: 1, con: 2, int: -1, wis: 7, cha: 3 },
        weapons: [{ name: "Mace", reach: "melee", toHit: 5, dice: [d(1, 6)], modifier: 2 }],
        spells: ["Sacred Flame", "Bless", "Guiding Bolt", "Blindness/Deafness", "Hold Person"],
        casting: { dc: 15, toHit: 7, highestSlot: 3 },
    },
} satisfies Record<string, StatBlock>;

export const FOES = {
    bandit: {
        name: "Bandit", ac: 12, hp: 11, humanoid: true, attacksPerTurn: 1,
        saves: { str: 0, dex: 1, con: 1, int: 0, wis: 0, cha: 0 },
        weapons: [
            { name: "Scimitar", reach: "melee", toHit: 3, dice: [d(1, 6)], modifier: 1 },
            { name: "Light Crossbow", reach: "ranged", toHit: 3, dice: [d(1, 8)], modifier: 1 },
        ],
        spells: [],
    },
    "bandit-captain": {
        name: "Bandit Captain", ac: 15, hp: 52, humanoid: true, attacksPerTurn: 2,
        saves: { str: 4, dex: 5, con: 2, int: 2, wis: 2, cha: 2 },
        weapons: [
            { name: "Scimitar", reach: "melee", toHit: 5, dice: [d(1, 6)], modifier: 3 },
            { name: "Pistol", reach: "ranged", toHit: 5, dice: [d(1, 10)], modifier: 3 },
        ],
        spells: [],
    },
    ogre: {
        name: "Ogre", ac: 11, hp: 68, humanoid: false, attacksPerTurn: 1,
        saves: { str: 4, dex: -1, con: 3, int: -3, wis: -2, cha: -2 },
        weapons: [
            { name: "Greatclub", reach: "melee", toHit: 6, dice: [d(2, 8)], modifier: 4 },
            { name: "Javelin", reach: "ranged", toHit: 6, dice: [d(2, 6)], modifier: 4 },
        ],
        spells: [],
    },
    owlbear: {
        name: "Owlbear", ac: 13, hp: 59, humanoid: false, attacksPerTurn: 2,
        saves: { str: 5, dex: 1, con: 3, int: -4, wis: 1, cha: -2 },
        weapons: [{ name: "Rend", reach: "melee", toHit: 7, dice: [d(2, 8)], modifier: 5 }],
        spells: [],
    },
    knight: {
        name: "Knight", ac: 18, hp: 52, humanoid: true, attacksPerTurn: 2,
        saves: { str: 3, dex: 0, con: 4, int: 0, wis: 2, cha: 2 },
        weapons: [
            { name: "Greatsword", reach: "melee", toHit: 5, dice: [d(2, 6), d(1, 8)], modifier: 3 },
            { name: "Heavy Crossbow", reach: "ranged", toHit: 2, dice: [d(2, 10), d(1, 8)], modifier: 0 },
        ],
        spells: [],
    },
    "warrior-veteran": {
        name: "Warrior Veteran", ac: 17, hp: 65, humanoid: true, attacksPerTurn: 2,
        saves: { str: 3, dex: 1, con: 2, int: 0, wis: 0, cha: 0 },
        weapons: [
            { name: "Greatsword", reach: "melee", toHit: 5, dice: [d(2, 6)], modifier: 3 },
            { name: "Heavy Crossbow", reach: "ranged", toHit: 3, dice: [d(2, 10)], modifier: 1 },
        ],
        spells: [],
    },
    gladiator: {
        name: "Gladiator", ac: 16, hp: 112, humanoid: true, attacksPerTurn: 3,
        saves: { str: 7, dex: 5, con: 6, int: 0, wis: 4, cha: 2 },
        weapons: [{ name: "Spear", reach: "melee", toHit: 7, dice: [d(2, 6)], modifier: 4 }],
        spells: [],
    },
} satisfies Record<string, StatBlock>;
