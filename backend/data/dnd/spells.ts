import type { DndCondition } from "../../modules/worth/dnd/creature.ts";
import type { Dice } from "../../modules/worth/dnd/dice.ts";
import type { Ability } from "../../types/stats.ts";

export interface Spell {
    name: string;
    level: number;
    description: string;
    //A number is how many creatures it reaches at its own level, with one more for each level above
    reaches: "area" | "one" | number;
    save?: Ability;
    dice?: Dice;
    dicePerLevel?: number;
    halfOnSave?: boolean;
    inflicts?: { slug: DndCondition; onlyHumanoids?: boolean };
    blesses?: boolean;
}

//SRD 5.2.1: a cantrip rolls two dice at level 5, the level of every ready-made hero
export const SPELLS: Spell[] = [
    {
        name: "Fire Bolt", level: 0, reaches: "one", dice: { count: 2, sides: 10 },
        description: "Cantrip. Attack roll for 2d10 fire damage.",
    },
    {
        name: "Sacred Flame", level: 0, reaches: "one", save: "dex", dice: { count: 2, sides: 8 },
        description: "Cantrip. Dexterity save, or take 2d8 radiant damage.",
    },
    {
        name: "Bless", level: 1, reaches: 3, blesses: true,
        description: "Each creature adds 1d4 to its attack rolls and saves.",
    },
    {
        name: "Guiding Bolt", level: 1, reaches: "one", dice: { count: 4, sides: 6 }, dicePerLevel: 1,
        inflicts: { slug: "guiding bolt" },
        description: "Attack roll for 4d6 radiant damage. On a hit, the next attack against the target has advantage.",
    },
    {
        name: "Blindness/Deafness", level: 2, reaches: 1, save: "con", inflicts: { slug: "blinded" },
        description: "Constitution save, or be blinded: attacks against the target have advantage, and its own have disadvantage. It saves again after each of its turns.",
    },
    {
        name: "Hold Person", level: 2, reaches: 1, save: "wis", inflicts: { slug: "paralyzed", onlyHumanoids: true },
        description: "Humanoids only. Wisdom save, or be paralyzed: the target can't attack, attacks against it have advantage, and hits from up close are critical. It saves again after each of its turns.",
    },
    {
        name: "Shatter", level: 2, reaches: "area", save: "con", dice: { count: 3, sides: 8 }, dicePerLevel: 1, halfOnSave: true,
        description: "Everyone in the area takes 3d8 thunder damage, or half with a Constitution save.",
    },
    {
        name: "Fireball", level: 3, reaches: "area", save: "dex", dice: { count: 8, sides: 6 }, dicePerLevel: 1, halfOnSave: true,
        description: "Everyone in the area takes 8d6 fire damage, or half with a Dexterity save.",
    },
];
