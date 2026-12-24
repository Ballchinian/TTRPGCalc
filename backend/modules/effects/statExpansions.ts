import type { AffectedStat, StatGroup } from "../../types/effect.ts";
import type { StatName } from "../../types/stats.ts";

const allSkills: StatName[] = [
    "acrobatics", "arcana", "athletics", "crafting", "deception",
    "diplomacy", "intimidation", "medicine", "nature", "occultism",
    "perception", "performance", "religion", "society", "stealth",
    "survival", "thievery"
];

const saves: StatName[] = ["fortitude", "reflex", "will"];

const STAT_EXPANSIONS: Record<StatGroup, AffectedStat[]> & Partial<Record<StatName, StatName[]>> = {
    checks: [...allSkills, ...saves, "strHit", "dexHit"],
    attacks: ["strHit", "dexHit", "spellAttack"],
    skills: allSkills,
    saves: saves,
    dcs: ["ac", "dc"],

    strChecks: ["athletics", "strHit"],
    strDamage: ["str"],
    //The sheet has no Constitution check of its own, only the Fortitude save
    conChecks: ["fortitude"],
    dexChecks: ["ac", "acrobatics", "stealth", "thievery", "reflex", "dexHit"],
    intChecks: ["arcana", "crafting", "occultism", "society"],
    wisChecks: ["medicine", "nature", "perception", "religion", "survival", "will"],
    chaChecks: ["deception", "diplomacy", "intimidation", "performance"],
};

export default STAT_EXPANSIONS;
