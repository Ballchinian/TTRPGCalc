import { CLASS_FEATURES } from "../data/classFeatures";
import { bestAttacks, readWeapon } from "./pathbuilderWeapons";
import {
    ABILITIES, DERIVED_STAT_NAMES, NO_DEX_CAP, SKILL_NAMES, deriveStat, emptyProficiencies, rankFromBonus,
} from "./proficiency";
import { runeRank } from "./runeRank";

const WEAPON_PROFS = ["simple", "martial", "unarmed", "advanced"];
const ARMOUR_PROFS = ["unarmored", "light", "medium", "heavy"];
const SAVES = ["fortitude", "reflex", "will"];
const DC_BASE = 10;

const toNumber = (value) => Number(value) || 0;
const abilityModifier = (score) => Math.floor(((Number(score) || 10) - 10) / 2);

function classOptionOf(build) {
    const feature = String(build.class || "").trim().toLowerCase();
    const def = CLASS_FEATURES[feature];
    if (!def) return null;
    const specials = (Array.isArray(build.specials) ? build.specials : []).map(s => String(s).toLowerCase());
    const style = Object.entries(def.styles ?? {}).find(([, { label }]) => specials.includes(label.toLowerCase()))?.[0];
    return { feature, ...(style && { style }), config: {} };
}

function casterOf(build) {
    const casters = build.spellCasters || [];
    return casters.find(c => toNumber(c?.proficiency) > 0) || casters[0];
}

function proficienciesOf(build, dcBonus) {
    const bonuses = build.proficiencies || {};
    const best = (names) => Math.max(...names.map(name => toNumber(bonuses[name])));
    const worn = String((build.armor || []).find(a => a?.worn)?.prof || "").toLowerCase();
    const proficiencies = emptyProficiencies();
    ["perception", ...SAVES, ...SKILL_NAMES].forEach(name => { proficiencies[name] = rankFromBonus(bonuses[name]); });
    return {
        ...proficiencies,
        attack: rankFromBonus(best(WEAPON_PROFS)),
        ac: rankFromBonus(ARMOUR_PROFS.includes(worn) ? bonuses[worn] : best(ARMOUR_PROFS)),
        dc: rankFromBonus(dcBonus),
    };
}

function armourOf({ acTotal }) {
    const dexterity = Number(acTotal?.acAbilityBonus);
    return {
        bonus: toNumber(acTotal?.acItemBonus),
        dexCap: Number.isFinite(dexterity) ? Math.max(0, dexterity) : NO_DEX_CAP,
    };
}

function spellOrClassDC(build, caster, { level, abilities }) {
    if (caster) return DC_BASE + level + toNumber(caster.proficiency) + abilityModifier(build.abilities[caster.ability]);
    const classBonus = toNumber(build.proficiencies?.classDC);
    return classBonus > 0 ? DC_BASE + level + classBonus + (abilities[build.keyability] ?? 0) : 0;
}

function healthOf({ attributes }, { level, abilities }) {
    const perLevel = toNumber(attributes?.classhp) + toNumber(attributes?.bonushpPerLevel) + abilities.con;
    return toNumber(attributes?.ancestryhp) + toNumber(attributes?.bonushp) + perLevel * level;
}

//PF2e: Devise a Stratagem swaps Intelligence in for the better of Strength and Dexterity
function attackStats(build, statBuild) {
    const { str, dex, int } = statBuild.abilities;
    const { melee, ranged } = bestAttacks(Array.isArray(build.weapons) ? build.weapons : []);
    const withIntelligence = melee !== null ? melee - Math.max(str, dex) + int
        : ranged !== null ? ranged - dex + int
        : null;
    return {
        strHit: melee ?? deriveStat("strHit", statBuild),
        dexHit: ranged ?? deriveStat("dexHit", statBuild),
        intHit: withIntelligence ?? deriveStat("intHit", statBuild),
    };
}

function flatStatsOf(build, caster, statBuild) {
    const { speed, speedBonus } = build.attributes || {};
    const built = (names) => Object.fromEntries(names.map(name => [name, deriveStat(name, statBuild)]));
    const wornRunes = (build.armor || []).filter(a => a?.worn).map(a => runeRank(a.res, "resilient"));
    return {
        ac: toNumber(build.acTotal?.acTotal),
        dc: spellOrClassDC(build, caster, statBuild),
        ...statBuild.abilities,
        ...attackStats(build, statBuild),
        health: healthOf(build, statBuild),
        ...(Number(speed) > 0 && { speed: Number(speed) + toNumber(speedBonus) }),
        resilient: Math.max(0, ...wornRunes),
        ...built(SAVES),
        skills: built(["perception", ...SKILL_NAMES]),
    };
}

export function parsePathbuilder(payload) {
    const build = payload?.build ?? payload;
    if (!build || typeof build !== "object" || !build.abilities) {
        throw new Error("This doesn't look like a Pathbuilder export (no character data found).");
    }
    const caster = casterOf(build);
    const statBuild = {
        level: Number(build.level) || 1,
        abilities: Object.fromEntries(ABILITIES.map(name => [name, abilityModifier(build.abilities[name])])),
        proficiencies: proficienciesOf(build, caster ? caster.proficiency : build.proficiencies?.classDC),
        dcAbility: (caster ? caster.ability : build.keyability) || "cha",
        armour: armourOf(build),
    };
    const flatStats = flatStatsOf(build, caster, statBuild);
    const { level, proficiencies, dcAbility, armour } = statBuild;
    const derivedStats = DERIVED_STAT_NAMES.filter(name => deriveStat(name, statBuild) === (flatStats.skills[name] ?? flatStats[name]));

    return {
        characterName: build.name || "Imported Character",
        level,
        flatStats,
        weapons: (Array.isArray(build.weapons) ? build.weapons : []).map(readWeapon),
        classOption: classOptionOf(build),
        builder: { proficiencies, dcAbility, armour, derivedStats },
    };
}
