import {
    ABILITIES, DERIVED_STAT_NAMES, defaultArmour, deriveStats, emptyProficiencies, recordOf, type DerivedStatName,
} from "../../utils/proficiency";
import { DEFAULT_CHARACTER_STATS } from "./characterForm";
import type { CharacterForm, SheetStatName, SheetStats, TypedNumber } from "./characterForm";

type BuildFields = Pick<CharacterForm, "level" | "characterStats" | "proficiencies" | "dcAbility" | "armour">;

type BuiltStats = Record<DerivedStatName, number>;

export const statValue = (stats: SheetStats, name: SheetStatName) => ({ ...stats, ...stats.skills })[name];

export const withStat = (stats: SheetStats, name: SheetStatName, value: TypedNumber): SheetStats => (name in stats.skills
    ? { ...stats, skills: { ...stats.skills, [name]: value } }
    : { ...stats, [name]: value });

export function buildStats({ level, characterStats, proficiencies, dcAbility, armour }: BuildFields): BuiltStats {
    const abilities = recordOf(ABILITIES, a => Number(characterStats[a]) || 0);
    return deriveStats({ level: Number(level) || 0, abilities, proficiencies, dcAbility, armour });
}

export const withBuilt = (stats: SheetStats, built: BuiltStats, names: DerivedStatName[]) => names
    .filter(name => Number.isFinite(built[name]) && statValue(stats, name) !== built[name])
    .reduce<SheetStats>((next, name) => withStat(next, name, built[name]), stats);

const UNTRAINED: BuildFields = {
    level: 1, characterStats: DEFAULT_CHARACTER_STATS, proficiencies: emptyProficiencies(), dcAbility: "cha", armour: defaultArmour(),
};
export const UNTRAINED_STATS = withBuilt(DEFAULT_CHARACTER_STATS, buildStats(UNTRAINED), DERIVED_STAT_NAMES);
