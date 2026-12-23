import { ABILITIES, DERIVED_STATS, defaultArmour, deriveStats, emptyProficiencies } from "../../utils/proficiency";
import { DEFAULT_CHARACTER_STATS } from "./characterForm";

export const statValue = (stats, name) => stats.skills[name] ?? stats[name];

export const withStat = (stats, name, value) => (name in stats.skills
    ? { ...stats, skills: { ...stats.skills, [name]: value } }
    : { ...stats, [name]: value });

export function buildStats({ level, characterStats, proficiencies, dcAbility, armour }) {
    const abilities = Object.fromEntries(ABILITIES.map(a => [a, Number(characterStats[a]) || 0]));
    return deriveStats({ level: Number(level) || 0, abilities, proficiencies, dcAbility, armour });
}

export const withBuilt = (stats, built, names) => names
    .filter(name => Number.isFinite(built[name]) && statValue(stats, name) !== built[name])
    .reduce((next, name) => withStat(next, name, built[name]), stats);

const UNTRAINED = {
    level: 1, characterStats: DEFAULT_CHARACTER_STATS, proficiencies: emptyProficiencies(), dcAbility: "cha", armour: defaultArmour(),
};
export const UNTRAINED_STATS = withBuilt(DEFAULT_CHARACTER_STATS, buildStats(UNTRAINED), Object.keys(DERIVED_STATS));
