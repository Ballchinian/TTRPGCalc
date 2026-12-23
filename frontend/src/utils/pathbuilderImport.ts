import { CLASS_FEATURES } from "../data/classFeatures";
import { SAVES, statsFromBuild, type FlatStats, type ImportedBuild, type ImportedCharacter } from "./importedCharacter";
import { bestAttacks, readWeapon, type PathbuilderWeapon } from "./pathbuilderWeapons";
import {
    ABILITIES, NO_DEX_CAP, SKILL_NAMES, deriveStat, emptyProficiencies, rankFromBonus, recordOf,
    type Ability, type Armour, type DerivedStatName, type Proficiencies, type ProficiencyKey,
} from "./proficiency";
import { runeRank } from "./runeRank";
import type { ClassOption } from "../../../backend/types/classFeature.ts";

interface Caster {
    proficiency?: unknown;
    ability: Ability;
}

interface PathbuilderBuild {
    name?: string;
    class?: string;
    level?: unknown;
    abilities: Partial<Record<Ability, unknown>>;
    keyability?: Ability;
    specials?: unknown[];
    spellCasters?: Caster[];
    proficiencies?: Partial<Record<string, unknown>>;
    armor?: ({ worn?: boolean; prof?: string; res?: string } | null)[];
    acTotal?: { acTotal?: unknown; acAbilityBonus?: unknown; acItemBonus?: unknown };
    attributes?: Partial<Record<"ancestryhp" | "classhp" | "bonushp" | "bonushpPerLevel" | "speed" | "speedBonus", unknown>>;
    weapons?: PathbuilderWeapon[];
}

export type PathbuilderExport = PathbuilderBuild & { build?: PathbuilderBuild };

const WEAPON_PROFS = ["simple", "martial", "unarmed", "advanced"];
const ARMOUR_PROFS = ["unarmored", "light", "medium", "heavy"];
const DC_BASE = 10;

const toNumber = (value: unknown) => Number(value) || 0;
const abilityModifier = (score: unknown) => Math.floor(((Number(score) || 10) - 10) / 2);

function classOptionOf(build: PathbuilderBuild): ClassOption | null {
    const feature = String(build.class || "").trim().toLowerCase();
    const def = CLASS_FEATURES[feature];
    if (!def) return null;
    const specials = (Array.isArray(build.specials) ? build.specials : []).map(s => String(s).toLowerCase());
    const style = Object.entries(def.styles ?? {}).find(([, { label }]) => specials.includes(label.toLowerCase()))?.[0];
    return { feature, ...(style && { style }), config: {} };
}

function casterOf(build: PathbuilderBuild) {
    const casters = build.spellCasters || [];
    return casters.find(c => toNumber(c?.proficiency) > 0) || casters[0];
}

function proficienciesOf(build: PathbuilderBuild, dcBonus: unknown): Proficiencies {
    const bonuses = build.proficiencies || {};
    const best = (names: string[]) => Math.max(...names.map(name => toNumber(bonuses[name])));
    const worn = String((build.armor || []).find(a => a?.worn)?.prof || "").toLowerCase();
    const proficiencies = emptyProficiencies();
    const listed: ProficiencyKey[] = ["perception", ...SAVES, ...SKILL_NAMES];
    listed.forEach(name => { proficiencies[name] = rankFromBonus(bonuses[name]); });
    return {
        ...proficiencies,
        attack: rankFromBonus(best(WEAPON_PROFS)),
        ac: rankFromBonus(ARMOUR_PROFS.includes(worn) ? bonuses[worn] : best(ARMOUR_PROFS)),
        dc: rankFromBonus(dcBonus),
    };
}

function armourOf({ acTotal }: PathbuilderBuild): Armour {
    const dexterity = Number(acTotal?.acAbilityBonus);
    return {
        bonus: toNumber(acTotal?.acItemBonus),
        dexCap: Number.isFinite(dexterity) ? Math.max(0, dexterity) : NO_DEX_CAP,
    };
}

function spellOrClassDC(build: PathbuilderBuild, caster: Caster | undefined, { level, abilities }: ImportedBuild) {
    if (caster) return DC_BASE + level + toNumber(caster.proficiency) + abilityModifier(build.abilities[caster.ability]);
    const classBonus = toNumber(build.proficiencies?.classDC);
    return classBonus > 0 ? DC_BASE + level + classBonus + ((build.keyability && abilities[build.keyability]) || 0) : 0;
}

function healthOf({ attributes }: PathbuilderBuild, { level, abilities }: ImportedBuild) {
    const perLevel = toNumber(attributes?.classhp) + toNumber(attributes?.bonushpPerLevel) + abilities.con;
    return toNumber(attributes?.ancestryhp) + toNumber(attributes?.bonushp) + perLevel * level;
}

//PF2e: Devise a Stratagem swaps Intelligence in for the better of Strength and Dexterity
function attackStats(build: PathbuilderBuild, statBuild: ImportedBuild) {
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

function flatStatsOf(build: PathbuilderBuild, caster: Caster | undefined, statBuild: ImportedBuild): FlatStats {
    const { speed, speedBonus } = build.attributes || {};
    const built = <Name extends DerivedStatName>(names: readonly Name[]) => recordOf(names, name => deriveStat(name, statBuild));
    const wornRunes = (build.armor || []).filter(a => a?.worn).map(a => runeRank(a?.res, "resilient"));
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

export function parsePathbuilder(payload: PathbuilderExport | null | undefined): ImportedCharacter {
    const build = payload?.build ?? payload;
    if (!build || typeof build !== "object" || !build.abilities) {
        throw new Error("This doesn't look like a Pathbuilder export (no character data found).");
    }
    const caster = casterOf(build);
    const statBuild: ImportedBuild = {
        level: Number(build.level) || 1,
        abilities: recordOf(ABILITIES, name => abilityModifier(build.abilities[name])),
        proficiencies: proficienciesOf(build, caster ? caster.proficiency : build.proficiencies?.classDC),
        dcAbility: (caster ? caster.ability : build.keyability) || "cha",
        armour: armourOf(build),
    };
    const flatStats = flatStatsOf(build, caster, statBuild);
    const { level, proficiencies, dcAbility, armour } = statBuild;

    return {
        characterName: build.name || "Imported Character",
        level,
        flatStats,
        weapons: (Array.isArray(build.weapons) ? build.weapons : []).map(readWeapon),
        classOption: classOptionOf(build),
        builder: { proficiencies, dcAbility, armour, derivedStats: statsFromBuild(flatStats, statBuild) },
    };
}
