import { capitalise } from "./capitalise";
import {
    ABILITIES, DERIVED_STAT_NAMES, SKILL_NAMES, defaultArmour, deriveStat, emptyProficiencies, proficiencyTotal, rankFromIndex,
} from "./proficiency";

const SAVES = ["fortitude", "reflex", "will"];

//Foundry's PF2e system abbreviated skill names before version 5
const OLD_SKILL_KEYS = {
    acrobatics: "acr", arcana: "arc", athletics: "ath", crafting: "cra", deception: "dec", diplomacy: "dip",
    intimidation: "itm", medicine: "med", nature: "nat", occultism: "occ", performance: "prf", religion: "rel",
    society: "soc", stealth: "ste", survival: "sur", thievery: "thi",
};

const toNumber = (value) => Number(value) || 0;
const toList = (value) => (Array.isArray(value) ? value : []);
const damageTypeOf = (text) => capitalise(String(text ?? "").trim());

//Foundry's PF2e system stored an ability as its score before it stored the modifier
function abilityModifier(ability) {
    if (typeof ability?.mod === "number") return ability.mod;
    return typeof ability?.value === "number" ? Math.floor((ability.value - 10) / 2) : 0;
}

const skillNumber = (skills, name, field) =>
    [name, OLD_SKILL_KEYS[name]].map(key => skills?.[key]?.[field]).find(value => typeof value === "number");

const modifiersOf = (list) => toList(list)
    .map(entry => ({ damageType: damageTypeOf(entry?.type), value: toNumber(entry?.value) }))
    .filter(entry => entry.damageType);

const immunitiesOf = (list) => toList(list)
    .map(entry => damageTypeOf(typeof entry === "string" ? entry : entry?.type))
    .filter(Boolean);

function classOptionOf(items) {
    const feature = String(items.find(i => i.type === "class")?.name || "").trim().toLowerCase();
    return feature ? { feature, config: {} } : null;
}

function proficienciesOf({ perception, attributes, saves, skills }, attack) {
    const perceptionRank = typeof perception?.rank === "number" ? perception.rank : attributes?.perception?.rank;
    return {
        ...emptyProficiencies(),
        attack,
        perception: rankFromIndex(perceptionRank),
        ...Object.fromEntries(SAVES.map(save => [save, rankFromIndex(saves?.[save]?.rank)])),
        ...Object.fromEntries(SKILL_NAMES.map(skill => [skill, rankFromIndex(skillNumber(skills, skill, "rank"))])),
    };
}

function dcOf(caster) {
    const dc = caster?.system?.spelldc?.value ?? caster?.system?.statistic?.dc?.value;
    return typeof dc === "number" ? dc : 0;
}

//Foundry exports no attack bonus, so each is worked out from the rank picked in the import dialog
function flatStatsOf({ attributes, perception, saves, skills }, { level, abilities, proficiencies }, caster) {
    const hitWith = (ability) => proficiencyTotal(proficiencies.attack, abilities[ability], level);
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
        ...Object.fromEntries(SAVES.map(save => [save, toNumber(saves?.[save]?.value)])),
        skills: {
            perception: toNumber(perception?.value ?? attributes?.perception?.value),
            ...Object.fromEntries(SKILL_NAMES.map(skill => [skill, skillNumber(skills, skill, "value") ?? 0])),
        },
    };
}

export function parseFoundry(payload, { martialRank = "trained" } = {}) {
    const actor = payload?.system ? payload : (payload?.actor ?? payload);
    const system = actor?.system;
    if (!system?.abilities) {
        throw new Error("This doesn't look like a Foundry PF2e actor export (no system.abilities found).");
    }
    const items = toList(actor.items);
    const caster = items.find(i => i.type === "spellcastingEntry");
    const statBuild = {
        level: Number(system.details?.level?.value) || 1,
        abilities: Object.fromEntries(ABILITIES.map(name => [name, abilityModifier(system.abilities[name])])),
        proficiencies: proficienciesOf(system, martialRank),
        dcAbility: caster?.system?.ability?.value || "cha",
        armour: defaultArmour(),
    };
    const flatStats = flatStatsOf(system, statBuild, caster);
    const { level, proficiencies, dcAbility, armour } = statBuild;
    const derivedStats = DERIVED_STAT_NAMES.filter(name => deriveStat(name, statBuild) === (flatStats.skills[name] ?? flatStats[name]));

    return {
        characterName: actor.name || "Imported Character",
        builder: { proficiencies, dcAbility, armour, derivedStats },
        level,
        flatStats,
        weapons: [],
        resistances: modifiersOf(system.attributes?.resistances),
        weaknesses: modifiersOf(system.attributes?.weaknesses),
        immunities: immunitiesOf(system.attributes?.immunities),
        classOption: classOptionOf(items),
    };
}
