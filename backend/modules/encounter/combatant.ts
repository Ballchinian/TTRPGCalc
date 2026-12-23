import { createResourcePool, type StoredResources } from "../../utility/resources.ts";
import type { ClassOption } from "../../types/classFeature.ts";
import type { Combatant, Defences } from "../../types/combatant.ts";
import type { Side } from "../../types/condition.ts";
import type { CharacterStats } from "../../types/stats.ts";

//Sheets saved before a field existed come without it
export interface StoredCharacter extends Defences {
    _id: string;
    characterName: string;
    level?: number;
    image?: string | null;
    stats?: CharacterStats;
    classOption?: ClassOption | null;
    resources?: StoredResources | null;
}

//Not idempotent: only for a stored sheet, never for a creature whose saves already include the rune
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

export function createBattleCharacter(
    char: StoredCharacter, side: Side, displayName?: string | null, options: { id?: string; image?: string | null } = {},
): Combatant {
    return {
        id: options.id ?? clockedId(char),
        sourceID: char._id,
        baseName: char.characterName,
        name: displayName ?? char.characterName,
        level: char.level ?? 1,
        image: options.image ?? char.image ?? null,
        side,
        effects: [],
        offGuardSources: [],
        mapAttacks: 0,
        spentRiders: [],
        turnEndedRound: null,
        critSpec: false,
        actionsRemaining: [true, true, true],
        stats: {
            ...foldResilientSaves(char.stats),
            //Sheets saved before stats were grouped have no attributes, and start at 0 HP
            maxHealth: char.stats?.attributes?.hp ?? 0,
            currentHealth: char.stats?.attributes?.hp ?? 0,
        },
        resistances: char.resistances ?? [],
        weaknesses: char.weaknesses ?? [],
        immunities: char.immunities ?? [],
        classOption: char.classOption ?? null,
        resources: createResourcePool(char.resources),
    };
}
