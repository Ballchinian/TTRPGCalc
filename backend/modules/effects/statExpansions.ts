import type { StatGroup } from "../../types/effect.ts";
import type { StatName } from "../../types/stats.ts";

const allSkills: StatName[] = [
    "acrobatics", "arcana", "athletics", "crafting", "deception",
    "diplomacy", "intimidation", "medicine", "nature", "occultism",
    "perception", "performance", "religion", "society", "stealth",
    "survival", "thievery"
];

const saves: StatName[] = ["fortitude", "reflex", "will"];

//Map of shorthand keys used in effect definitions to the real stat names they expand to
const STAT_EXPANSIONS: Record<StatGroup, StatName[]> & Partial<Record<StatName, StatName[]>> = {
    //everything you roll (attacks + skills + saves)
    checks: [...allSkills, ...saves, "strHit", "dexHit"],
    skills: allSkills,
    saves: saves,
    //everything opponents roll against
    dcs: ["ac", "dc"],

    //Strength-based checks and attack rolls
    strChecks: ["athletics", "strHit"],
    //The melee damage modifier, which enfeebled penalises alongside the Strength-based checks
    strDamage: ["str"],
    //Constitution-based rolls; the character sheet has no Constitution check, so this is the Fortitude save
    conChecks: ["fortitude"],
    dexChecks: ["ac", "acrobatics", "stealth", "thievery", "reflex", "dexHit"],
    intChecks: ["arcana", "crafting", "occultism", "society"],
    wisChecks: ["medicine", "nature", "perception", "religion", "survival", "will"],
    chaChecks: ["deception", "diplomacy", "intimidation", "performance"],
};

export default STAT_EXPANSIONS;
