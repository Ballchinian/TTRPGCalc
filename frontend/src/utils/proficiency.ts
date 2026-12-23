export const PROFICIENCY_RANKS = [
    { id: "untrained", label: "Untrained", bonus: 0 },
    { id: "trained", label: "Trained", bonus: 2 },
    { id: "expert", label: "Expert", bonus: 4 },
    { id: "master", label: "Master", bonus: 6 },
    { id: "legendary", label: "Legendary", bonus: 8 },
] as const;

export type ProficiencyRank = (typeof PROFICIENCY_RANKS)[number]["id"];

type NumberInput = number | string;

export const recordOf = <K extends string, V>(keys: readonly K[], valueFor: (key: K) => V) =>
    Object.fromEntries(keys.map(key => [key, valueFor(key)])) as Record<K, V>;

export const RANK_IDS = PROFICIENCY_RANKS.map(r => r.id);

export const rankBonus = (rank: ProficiencyRank | undefined) => PROFICIENCY_RANKS.find(r => r.id === rank)?.bonus ?? 0;

export const rankFromBonus = (bonus: unknown): ProficiencyRank => {
    const b = Number(bonus) || 0;
    let found: ProficiencyRank = "untrained";
    PROFICIENCY_RANKS.forEach(r => { if (b >= r.bonus) found = r.id; });
    return found;
};

//Foundry stores a rank as 0 to 4, and Pathbuilder as the bonus it grants
export const rankFromIndex = (index: unknown): ProficiencyRank =>
    RANK_IDS[Math.max(0, Math.min(RANK_IDS.length - 1, Number(index) || 0))] ?? "untrained";

export const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;

export type Ability = (typeof ABILITIES)[number];

export const ABILITY_LABELS: Record<Ability, string> = {
    str: "STR", dex: "DEX", con: "CON", int: "INT", wis: "WIS", cha: "CHA",
};

export const SKILL_ABILITY = {
    acrobatics: "dex", arcana: "int", athletics: "str", crafting: "int",
    deception: "cha", diplomacy: "cha", intimidation: "cha", medicine: "wis",
    nature: "wis", occultism: "int", performance: "cha", religion: "wis",
    society: "int", stealth: "dex", survival: "wis", thievery: "dex",
} as const satisfies Record<string, Ability>;

export type Skill = keyof typeof SKILL_ABILITY;

export const SKILL_NAMES = Object.keys(SKILL_ABILITY) as Skill[];

type BuiltStat = "ac" | "dc" | "perception" | "fortitude" | "reflex" | "will" | Skill;

export type ProficiencyKey = "attack" | BuiltStat;

export type Proficiencies = Record<ProficiencyKey, ProficiencyRank>;

export type DerivedStatName = "strHit" | "dexHit" | "intHit" | BuiltStat;

interface DerivedStat {
    prof: ProficiencyKey;
    ability: Ability | null;
    base?: number;
    armour?: boolean;
    skill?: boolean;
    label?: string;
}

export interface Armour {
    bonus: NumberInput;
    dexCap: NumberInput;
}

export interface StatBuild {
    level: NumberInput;
    abilities: Partial<Record<Ability, NumberInput>>;
    proficiencies: Partial<Proficiencies>;
    dcAbility?: Ability;
    armour?: Armour;
}

export const DERIVED_STATS: Record<DerivedStatName, DerivedStat> = {
    strHit: { prof: "attack", ability: "str", label: "Melee attack" },
    dexHit: { prof: "attack", ability: "dex", label: "Ranged attack" },
    intHit: { prof: "attack", ability: "int", label: "INT attack" },
    ac: { prof: "ac", ability: "dex", base: 10, armour: true, label: "AC" },
    dc: { prof: "dc", ability: null, base: 10, label: "Spell / Class DC" },
    fortitude: { prof: "fortitude", ability: "con", label: "Fortitude" },
    reflex: { prof: "reflex", ability: "dex", label: "Reflex" },
    will: { prof: "will", ability: "wis", label: "Will" },
    perception: { prof: "perception", ability: "wis", label: "Perception" },
    ...recordOf(SKILL_NAMES, skill => ({ prof: skill, ability: SKILL_ABILITY[skill], skill: true })),
};

export const DERIVED_STAT_NAMES = Object.keys(DERIVED_STATS) as DerivedStatName[];

export const PROFICIENCY_KEYS: readonly ProficiencyKey[] = ["attack", "ac", "dc", "perception", "fortitude", "reflex", "will", ...SKILL_NAMES];

export const emptyProficiencies = (): Proficiencies => recordOf(PROFICIENCY_KEYS, () => "untrained");

//Above any Dexterity modifier a PF2e character can have
export const NO_DEX_CAP = 10;

export const defaultArmour = (): Armour => ({ bonus: 0, dexCap: NO_DEX_CAP });

//PF2e: an untrained stat leaves the level out
export function proficiencyTotal(rank: ProficiencyRank, abilityMod: number, level: NumberInput) {
    const bonus = rankBonus(rank);
    return bonus > 0 ? Number(level) + bonus + abilityMod : abilityMod;
}

export function deriveStat(name: DerivedStatName, build: StatBuild): number;
export function deriveStat(name: string, build: StatBuild): number | undefined;
export function deriveStat(name: string, build: StatBuild): number | undefined {
    const def = (DERIVED_STATS as Partial<Record<string, DerivedStat>>)[name];
    if (!def) return undefined;
    const level = Number(build?.level) || 0;
    const abilities = build?.abilities ?? {};
    const rank = build?.proficiencies?.[def.prof] ?? "untrained";
    const abilityKey = def.ability ?? build?.dcAbility ?? "cha";
    const abilityMod = Number(abilities[abilityKey]) || 0;

    if (def.armour) {
        const armour = build?.armour ?? defaultArmour();
        const dexCap = Number.isFinite(Number(armour.dexCap)) ? Number(armour.dexCap) : NO_DEX_CAP;
        const bonus = rankBonus(rank);
        return (def.base ?? 0) + (bonus > 0 ? level + bonus : 0) + Math.min(abilityMod, dexCap) + (Number(armour.bonus) || 0);
    }
    return (def.base ?? 0) + proficiencyTotal(rank, abilityMod, level);
}

export function deriveStats(build: StatBuild): Record<DerivedStatName, number> {
    return recordOf(DERIVED_STAT_NAMES, name => deriveStat(name, build));
}

//PF2e: what most classes grant
const DEFAULT_CLASS_SKILLS = 3;
const CLASS_TRAINED_SKILLS: Partial<Record<string, number>> = {
    rogue: 7, bard: 4, investigator: 4, ranger: 4, swashbuckler: 4, wizard: 2,
};

//PF2e: one at 3rd level and at every odd level after
const skillIncreases = (level: NumberInput) => Math.max(0, Math.floor(((Number(level) || 1) - 1) / 2));

const BACKGROUND_SKILLS = 2;

export function trainedSkillAllowance({ classFeature, level, intMod }: { classFeature: string; level: NumberInput; intMod: NumberInput }) {
    const classSkills = CLASS_TRAINED_SKILLS[classFeature] ?? DEFAULT_CLASS_SKILLS;
    const intSkills = Math.max(0, Number(intMod) || 0);
    const increases = skillIncreases(level);
    return {
        total: classSkills + intSkills + BACKGROUND_SKILLS + increases,
        parts: [
            { label: "class", value: classSkills },
            { label: "background", value: BACKGROUND_SKILLS },
            { label: "INT", value: intSkills },
            { label: "skill increases", value: increases },
        ].filter(p => p.value > 0),
    };
}

export const trainedSkillCount = (proficiencies: Partial<Proficiencies>) =>
    SKILL_NAMES.filter(skill => rankBonus(proficiencies?.[skill]) > 0).length;
