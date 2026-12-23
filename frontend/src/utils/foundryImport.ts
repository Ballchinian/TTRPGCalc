import { capitalise } from "./capitalise";
import { SAVES, statsFromBuild, type FlatStats, type ImportedBuild, type ImportedCharacter } from "./importedCharacter";
import {
    ABILITIES, SKILL_NAMES, defaultArmour, emptyProficiencies, proficiencyTotal, rankFromIndex, recordOf,
    type Ability, type Proficiencies, type ProficiencyRank, type Skill,
} from "./proficiency";

interface Statistic {
    value?: unknown;
    rank?: unknown;
    mod?: unknown;
    max?: unknown;
}

type Statistics = Partial<Record<string, Statistic>>;

interface FoundryItem {
    type?: string;
    name?: string;
    system?: { spelldc?: Statistic; statistic?: { dc?: Statistic }; ability?: { value?: Ability } };
}

interface FoundrySystem {
    abilities?: Statistics;
    attributes?: Statistics & { resistances?: unknown; weaknesses?: unknown; immunities?: unknown };
    details?: { level?: Statistic };
    perception?: Statistic;
    saves?: Statistics;
    skills?: Statistics;
}

interface FoundryActor {
    name?: string;
    system?: FoundrySystem;
    items?: unknown;
}

export type FoundryExport = FoundryActor & { actor?: FoundryActor };

//Foundry's PF2e system abbreviated skill names before version 5
const OLD_SKILL_KEYS: Record<Skill, string> = {
    acrobatics: "acr", arcana: "arc", athletics: "ath", crafting: "cra", deception: "dec", diplomacy: "dip",
    intimidation: "itm", medicine: "med", nature: "nat", occultism: "occ", performance: "prf", religion: "rel",
    society: "soc", stealth: "ste", survival: "sur", thievery: "thi",
};

const toNumber = (value: unknown) => Number(value) || 0;
const toList = <Item>(value: unknown): Item[] => (Array.isArray(value) ? value : []);
const damageTypeOf = (text: unknown) => capitalise(String(text ?? "").trim());

//Foundry's PF2e system stored an ability as its score before it stored the modifier
function abilityModifier(ability: Statistic | undefined) {
    if (typeof ability?.mod === "number") return ability.mod;
    return typeof ability?.value === "number" ? Math.floor((ability.value - 10) / 2) : 0;
}

const skillNumber = (skills: Statistics | undefined, name: Skill, field: "rank" | "value") =>
    [name, OLD_SKILL_KEYS[name]].map(key => skills?.[key]?.[field]).find(value => typeof value === "number");

const modifiersOf = (list: unknown) => toList<{ type?: unknown; value?: unknown } | null>(list)
    .map(entry => ({ damageType: damageTypeOf(entry?.type), value: toNumber(entry?.value) }))
    .filter(entry => entry.damageType);

const immunitiesOf = (list: unknown) => toList<string | { type?: unknown } | null>(list)
    .map(entry => damageTypeOf(typeof entry === "string" ? entry : entry?.type))
    .filter(Boolean);

function classOptionOf(items: FoundryItem[]) {
    const feature = String(items.find(i => i.type === "class")?.name || "").trim().toLowerCase();
    return feature ? { feature, config: {} } : null;
}

function proficienciesOf({ perception, attributes, saves, skills }: FoundrySystem, attack: ProficiencyRank): Proficiencies {
    const perceptionRank = typeof perception?.rank === "number" ? perception.rank : attributes?.perception?.rank;
    return {
        ...emptyProficiencies(),
        attack,
        perception: rankFromIndex(perceptionRank),
        ...recordOf(SAVES, save => rankFromIndex(saves?.[save]?.rank)),
        ...recordOf(SKILL_NAMES, skill => rankFromIndex(skillNumber(skills, skill, "rank"))),
    };
}

function dcOf(caster: FoundryItem | undefined) {
    const dc = caster?.system?.spelldc?.value ?? caster?.system?.statistic?.dc?.value;
    return typeof dc === "number" ? dc : 0;
}

//Foundry exports no attack bonus, so each is worked out from the rank picked in the import dialog
function flatStatsOf(
    { attributes, perception, saves, skills }: FoundrySystem,
    { level, abilities, proficiencies }: ImportedBuild,
    caster: FoundryItem | undefined,
): FlatStats {
    const hitWith = (ability: Ability) => proficiencyTotal(proficiencies.attack, abilities[ability], level);
    const speed = toNumber(attributes?.speed?.value);
    return {
        ac: toNumber(attributes?.ac?.value),
        dc: dcOf(caster),
        ...abilities,
        strHit: hitWith("str"),
        dexHit: hitWith("dex"),
        intHit: hitWith("int"),
        health: toNumber(attributes?.hp?.max),
        ...(speed > 0 && { speed }),
        //Foundry's save totals already include the resilient rune
        resilient: 0,
        ...recordOf(SAVES, save => toNumber(saves?.[save]?.value)),
        skills: {
            perception: toNumber(perception?.value ?? attributes?.perception?.value),
            ...recordOf(SKILL_NAMES, skill => skillNumber(skills, skill, "value") ?? 0),
        },
    };
}

export function parseFoundry(
    payload: FoundryExport | null | undefined, { martialRank = "trained" }: { martialRank?: ProficiencyRank } = {},
): ImportedCharacter {
    const actor = payload?.system ? payload : (payload?.actor ?? payload);
    const system = actor?.system;
    const abilities = system?.abilities;
    if (!actor || !abilities) {
        throw new Error("This doesn't look like a Foundry PF2e actor export (no system.abilities found).");
    }
    const items = toList<FoundryItem>(actor.items);
    const caster = items.find(i => i.type === "spellcastingEntry");
    const statBuild: ImportedBuild = {
        level: Number(system.details?.level?.value) || 1,
        abilities: recordOf(ABILITIES, name => abilityModifier(abilities[name])),
        proficiencies: proficienciesOf(system, martialRank),
        dcAbility: caster?.system?.ability?.value || "cha",
        armour: defaultArmour(),
    };
    const flatStats = flatStatsOf(system, statBuild, caster);
    const { level, proficiencies, dcAbility, armour } = statBuild;

    return {
        characterName: actor.name || "Imported Character",
        builder: { proficiencies, dcAbility, armour, derivedStats: statsFromBuild(flatStats, statBuild) },
        level,
        flatStats,
        weapons: [],
        resistances: modifiersOf(system.attributes?.resistances),
        weaknesses: modifiersOf(system.attributes?.weaknesses),
        immunities: immunitiesOf(system.attributes?.immunities),
        classOption: classOptionOf(items),
    };
}
