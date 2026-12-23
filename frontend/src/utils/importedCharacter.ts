import {
    DERIVED_STAT_NAMES, deriveStat, type Ability, type Armour, type DerivedStatName, type Proficiencies, type Skill,
} from "./proficiency";
import type { ClassOption } from "../../../backend/types/classFeature.ts";
import type { DamageAdjustment } from "../../../backend/types/combatant.ts";
import type { ImportedWeapon } from "./pathbuilderWeapons";

export const SAVES = ["fortitude", "reflex", "will"] as const;

type Save = (typeof SAVES)[number];

export type FlatStatName = Ability | Save | "ac" | "dc" | "strHit" | "dexHit" | "intHit" | "health" | "speed" | "resilient";

export interface FlatStats extends Partial<Record<FlatStatName, number>> {
    skills: Record<Skill | "perception", number>;
}

export interface ImportedBuild {
    level: number;
    abilities: Record<Ability, number>;
    proficiencies: Proficiencies;
    dcAbility: Ability;
    armour: Armour;
}

export interface ImportedCharacter {
    characterName: string;
    level: number;
    flatStats: FlatStats;
    weapons: ImportedWeapon[];
    classOption: ClassOption | null;
    builder: Omit<ImportedBuild, "level" | "abilities"> & { derivedStats: DerivedStatName[] };
    resistances?: DamageAdjustment[];
    weaknesses?: DamageAdjustment[];
    immunities?: string[];
}

//A stat that differs from what the build gives is kept as typed in
export function statsFromBuild({ skills, ...flat }: FlatStats, build: ImportedBuild) {
    const imported: Partial<Record<DerivedStatName, number>> = { ...flat, ...skills };
    return DERIVED_STAT_NAMES.filter(name => deriveStat(name, build) === imported[name]);
}
