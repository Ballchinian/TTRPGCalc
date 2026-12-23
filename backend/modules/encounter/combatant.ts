/*
    A character sheet becomes a creature in a fight.

    The one copy, which the store reads too.
*/

import { createResourcePool, type StoredResources } from "../../utility/resources.ts";
import type { ClassOption } from "../../types/classFeature.ts";
import type { Combatant, Defences } from "../../types/combatant.ts";
import type { Side } from "../../types/condition.ts";
import type { CharacterStats } from "../../types/stats.ts";

//A character sheet as it is saved. Sheets from before a field existed come without it
export interface StoredCharacter extends Defences {
    _id: string;
    characterName: string;
    level?: number;
    image?: string | null;
    stats?: CharacterStats;
    classOption?: ClassOption | null;
    resources?: StoredResources | null;
}

/*
    Folds the resilient rune (attributes.resilient) into the three saves, so every battle consumer sees
    the effective save. Kept separate on the stored model so the character sheet can show base saves
    plus the rune. Not idempotent: always call it with the stored character's stats, never a battle
    character's already folded ones.
*/
export function foldResilientSaves(stats: CharacterStats | undefined): CharacterStats | undefined {
    const res = stats?.attributes?.resilient ?? 0;
    if (!res || !stats?.saves) return stats;
    return {
        ...stats,
        saves: {
            ...stats.saves,
            fortitude: (stats.saves.fortitude ?? 0) + res,
            reflex: (stats.saves.reflex ?? 0) + res,
            will: (stats.saves.will ?? 0) + res,
        },
    };
}

const clockedId = (char: StoredCharacter) => `${char.characterName}-${Date.now()}-${Math.random().toString(36).slice(2)}`;

/*
    options: { id, image }. Live play supplies the image and lets the clock name the creature. An id
    is passed in where it has to be known beforehand.
*/
export function createBattleCharacter(
    char: StoredCharacter, side: Side, displayName?: string | null, options: { id?: string; image?: string | null } = {},
): Combatant {
    return {
        id: options.id ?? clockedId(char),
        sourceID: char._id,
        baseName: char.characterName,
        name: displayName ?? char.characterName,
        //Characters stored before the level field existed read as 1, matching the model's default
        level: char.level ?? 1,
        image: options.image ?? char.image ?? null,
        side,
        effects: [],
        offGuardSources: [],
        mapAttacks: 0,
        //Once-per-turn rider ids already spent by a landed Strike (e.g. the ranger's precision edge)
        spentRiders: [],
        //Round this creature last took its end-of-turn tick, so the round end knows not to repeat it
        turnEndedRound: null,
        /*
            Critical-specialization toggle, remembered per character for the whole battle (a fighter
            always has it, a wizard never does) instead of resetting on every action select. Nothing on
            the sheet records it, so it starts off.
        */
        critSpec: false,
        actionsRemaining: [true, true, true],
        stats: {
            ...foldResilientSaves(char.stats),
            //Optional chaining guards pre-namespacing characters so they degrade to 0 HP (prompting a
            //resave) instead of crashing the battle UI
            maxHealth: char.stats?.attributes?.hp ?? 0,
            currentHealth: char.stats?.attributes?.hp ?? 0,
        },
        resistances: char.resistances ?? [],
        weaknesses: char.weaknesses ?? [],
        immunities: char.immunities ?? [],
        classOption: char.classOption ?? null,
        //Spell slots and focus points as they stand this fight; empty when the sheet records none
        resources: createResourcePool(char.resources),
    };
}
