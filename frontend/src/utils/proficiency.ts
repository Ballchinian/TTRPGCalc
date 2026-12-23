/*
    The character builder's arithmetic, in one place: PF2e proficiency ranks, which ability each
    stat is built from, and the totals that come out. The sheet writes the results into the same
    flat stats the engine has always read (strHit, reflex, athletics...), so nothing downstream
    knows a builder exists; what is new is that the numbers now have a stated source. Shared with
    both importers so an imported build and a hand-built one agree on what a rank is worth.
*/

//Trained or better adds level + this bonus + the key ability; untrained adds the ability alone,
//with no level. That "no level" step is the whole reason untrained hurts as much as it does.
export const PROFICIENCY_RANKS = [
    { id: "untrained", label: "Untrained", bonus: 0 },
    { id: "trained", label: "Trained", bonus: 2 },
    { id: "expert", label: "Expert", bonus: 4 },
    { id: "master", label: "Master", bonus: 6 },
    { id: "legendary", label: "Legendary", bonus: 8 },
] as const;

export type ProficiencyRank = (typeof PROFICIENCY_RANKS)[number]["id"];

//A form field holds text while it is being typed into
type NumberInput = number | string;

const recordOf = <K extends string, V>(keys: readonly K[], valueFor: (key: K) => V) =>
    Object.fromEntries(keys.map(key => [key, valueFor(key)])) as Record<K, V>;

export const RANK_IDS = PROFICIENCY_RANKS.map(r => r.id);

export const rankBonus = (rank: ProficiencyRank | undefined) => PROFICIENCY_RANKS.find(r => r.id === rank)?.bonus ?? 0;

//Pathbuilder and Foundry both store a rank as the bonus it grants (0/2/4/6/8), so imports come
//back through here. An unrecognised number rounds down to the rank it clears.
export const rankFromBonus = (bonus: unknown): ProficiencyRank => {
    const b = Number(bonus) || 0;
    let found: ProficiencyRank = "untrained";
    PROFICIENCY_RANKS.forEach(r => { if (b >= r.bonus) found = r.id; });
    return found;
};

//Foundry stores a rank as 0-4 instead
export const rankFromIndex = (index: unknown): ProficiencyRank =>
    RANK_IDS[Math.max(0, Math.min(RANK_IDS.length - 1, Number(index) || 0))] ?? "untrained";

export const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;

export type Ability = (typeof ABILITIES)[number];

export const ABILITY_LABELS: Record<Ability, string> = {
    str: "STR", dex: "DEX", con: "CON", int: "INT", wis: "WIS", cha: "CHA",
};

//Each skill's key ability. Perception is Wisdom and sits with the skills on the sheet, but it is
//not one of them: nothing trains it as a skill and it has its own proficiency.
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

/*
    Every stat the builder can work out, keyed by the flat name the engine reads it under. `prof`
    names which proficiency rank builds it, `ability` which modifier. A `base` of 10 marks the two
    stats stored as full DCs rather than as modifiers, and `armour` marks AC as the one that takes
    an item bonus and caps the ability. Anything absent here (health, speed, the STR used for
    damage) has no proficiency behind it and stays typed in.
*/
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

//The proficiencies a sheet holds: one per derived stat, minus the three attack stats that share one
export const PROFICIENCY_KEYS: readonly ProficiencyKey[] = ["attack", "ac", "dc", "perception", "fortitude", "reflex", "will", ...SKILL_NAMES];

export const emptyProficiencies = (): Proficiencies => recordOf(PROFICIENCY_KEYS, () => "untrained");

//No armour worn: no item bonus, and Dexterity reaches AC uncapped. 10 stands in for that cap,
//since no PF2e character has a Dexterity modifier that high.
export const NO_DEX_CAP = 10;

export const defaultArmour = (): Armour => ({ bonus: 0, dexCap: NO_DEX_CAP });

//level + proficiency + ability, or ability alone when untrained
export function proficiencyTotal(rank: ProficiencyRank, abilityMod: number, level: NumberInput) {
    const bonus = rankBonus(rank);
    return bonus > 0 ? Number(level) + bonus + abilityMod : abilityMod;
}

/*
    One stat's built value, or undefined when the name is not one the builder owns.
    build: { level, abilities, proficiencies, dcAbility, armour }.
*/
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

//Every built value at once, for the sheet to lay over the stats the builder owns
export function deriveStats(build: StatBuild): Record<DerivedStatName, number> {
    return recordOf(DERIVED_STAT_NAMES, name => deriveStat(name, build));
}

//Trained skills a PF2e class starts with, before Intelligence and the background's two. Classes
//not listed get 3, which is what most of them grant.
const DEFAULT_CLASS_SKILLS = 3;
const CLASS_TRAINED_SKILLS: Partial<Record<string, number>> = {
    rogue: 7, bard: 4, investigator: 4, ranger: 4, swashbuckler: 4, wizard: 2,
};

//A skill increase at 3rd level and every odd level after. Most raise a skill already trained, so
//counting each as a new one makes the allowance generous rather than strict, which is the side to
//err on for a number nothing enforces.
const skillIncreases = (level: NumberInput) => Math.max(0, Math.floor(((Number(level) || 1) - 1) / 2));

const BACKGROUND_SKILLS = 2;

/*
    How many skills this character could be trained in, and where the allowance comes from. Nothing
    enforces it: the sheet reports the count beside it and lets any number through, since a
    simulator is exactly where you want to try the build the rules would not let you make.
*/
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
