import { CLASS_FEATURES, getFeatureConfigFields } from "../../data/classFeatures";
import dmgDieToString from "../../utils/dmgDieToString";
import parseDmgDie from "../../utils/parseDmgDie";
import { ABILITIES, DERIVED_STATS, NO_DEX_CAP, defaultArmour, emptyProficiencies } from "../../utils/proficiency";

//The Speed most PF2e ancestries walk at
const DEFAULT_SPEED = 25;

export const DEFAULT_CHARACTER_STATS = {
    ac: 0, dc: 0, strHit: 0, dexHit: 0, intHit: 0, health: 0, speed: DEFAULT_SPEED, resilient: 0, reflex: 0, fortitude: 0, will: 0,
    str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0,
    skills: {
        perception: 0, acrobatics: 0, athletics: 0, arcana: 0, crafting: 0, deception: 0, diplomacy: 0,
        intimidation: 0, medicine: 0, nature: 0, occultism: 0, performance: 0, religion: 0, society: 0,
        stealth: 0, survival: 0, thievery: 0,
    },
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
//PF2e creature levels run from -1 to 25
export const clampLevel = (level) => clamp(Number(level) || 1, -1, 25);

export const loadBuilder = (stored) => ({
    proficiencies: { ...emptyProficiencies(), ...(stored?.proficiencies ?? {}) },
    dcAbility: stored?.dcAbility ?? "cha",
    armour: { ...defaultArmour(), ...(stored?.armour ?? {}) },
    derivedStats: (stored?.derivedStats ?? []).filter(name => name in DERIVED_STATS),
});

const configFieldValue = (field, stored) => {
    if (field.type === "dmgDie" && stored) return stored.numRolled ? dmgDieToString(stored) : "";
    if (field.type === "text" || field.type === "select") return stored ?? field.default ?? "";
    return stored ?? field.default ?? 0;
};

export const buildClassConfig = (featureId, stored = {}) => Object.fromEntries(
    getFeatureConfigFields(featureId).map(f => [f.key, configFieldValue(f, stored[f.key])])
);

const toNamespacedStats = (flat) => {
    const { perception = 0, ...skills } = flat.skills ?? {};
    return {
        attributes: {
            ac: flat.ac, dc: flat.dc, hp: flat.health,
            ...Object.fromEntries(ABILITIES.map(a => [a, flat[a] ?? 0])),
            strHit: flat.strHit, dexHit: flat.dexHit, intHit: flat.intHit ?? 0,
            speed: flat.speed ?? DEFAULT_SPEED, resilient: flat.resilient ?? 0,
        },
        saves: { fortitude: flat.fortitude, reflex: flat.reflex, will: flat.will },
        perception,
        skills,
    };
};
const fromNamespacedStats = (stats) => {
    const a = stats?.attributes ?? {};
    const s = stats?.saves ?? {};
    return {
        ac: a.ac ?? 0, dc: a.dc ?? 0, strHit: a.strHit ?? 0, dexHit: a.dexHit ?? 0, intHit: a.intHit ?? 0,
        ...Object.fromEntries(ABILITIES.map(k => [k, a[k] ?? 0])),
        health: a.hp ?? 0, speed: a.speed ?? DEFAULT_SPEED, resilient: a.resilient ?? 0,
        fortitude: s.fortitude ?? 0, reflex: s.reflex ?? 0, will: s.will ?? 0,
        skills: { perception: stats?.perception ?? 0, ...(stats?.skills ?? {}) },
    };
};

export const mergeStats = (base, flat) => ({ ...base, ...flat, skills: { ...base.skills, ...flat.skills } });

export function classOptionFields(classOption) {
    const { feature, style, config } = classOption ?? {};
    if (!feature || !CLASS_FEATURES[feature]) return { classFeature: "", classStyle: "", classConfig: {} };
    return { classFeature: feature, classStyle: style ?? "", classConfig: buildClassConfig(feature, config ?? {}) };
}

export const formFromCharacter = (char) => ({
    characterName: char.characterName,
    level: char.level ?? 1,
    characterStats: mergeStats(DEFAULT_CHARACTER_STATS, fromNamespacedStats(char.stats)),
    imgUrl: char.image,
    resistances: char.resistances ?? [],
    weaknesses: char.weaknesses ?? [],
    immunities: char.immunities ?? [],
    ...classOptionFields(char.classOption),
    ...loadBuilder(char.builder),
    resources: { focusPoints: char.resources?.focusPoints ?? 0, spellSlots: char.resources?.spellSlots ?? [] },
});

function storedConfigValue(field, value) {
    if (field.type === "text") return String(value ?? field.default ?? "").trim().toLowerCase();
    if (field.type === "select") return String(value ?? field.default ?? "").trim();
    return Number(value) || 0;
}

function buildClassOption({ classFeature, classStyle, classConfig }) {
    if (!classFeature) return null;
    const config = {};
    for (const field of getFeatureConfigFields(classFeature)) {
        const value = classConfig[field.key];
        const dice = field.type === "dmgDie" ? parseDmgDie(String(value ?? "")) : null;
        if (!dice) config[field.key] = storedConfigValue(field, value);
        else if (!dice.errors) config[field.key] = dice;
    }
    return { feature: classFeature, style: classStyle || undefined, config };
}

//The server rejects the whole save when an armour number is out of range
const storedArmour = ({ bonus, dexCap }) => ({
    bonus: clamp(Number(bonus) || 0, 0, 20),
    dexCap: Number.isFinite(Number(dexCap)) ? clamp(Number(dexCap), 0, NO_DEX_CAP) : NO_DEX_CAP,
});

export function buildCharacterPayload(form) {
    return {
        characterName: form.characterName,
        level: clampLevel(form.level),
        stats: toNamespacedStats(form.characterStats),
        image: form.imgUrl,
        resistances: form.resistances,
        weaknesses: form.weaknesses,
        immunities: form.immunities,
        classOption: buildClassOption(form),
        builder: {
            proficiencies: form.proficiencies,
            dcAbility: form.dcAbility,
            armour: storedArmour(form.armour),
            derivedStats: form.derivedStats,
        },
        resources: form.resources,
    };
}

const sameName = (a, b) => a?.toLowerCase() === b.trim().toLowerCase();
const findDuplicate = ({ characterName, characterStorage }, characterID) =>
    (characterStorage ?? []).find(c => c && c._id !== characterID && sameName(c.characterName, characterName));
const notNumeric = (value) => value === "" || Number.isNaN(Number(value));

export function findFormErrors(form, characterID) {
    const { skills, ...stats } = form.characterStats;
    const errors = Object.fromEntries(Object.entries({ ...stats, ...skills })
        .filter(([, value]) => notNumeric(value))
        .map(([key]) => [key, `${key} must be a number!`]));
    if (!form.characterName?.trim()) return { ...errors, characterName: "Character name is required." };

    const duplicate = findDuplicate(form, characterID);
    if (duplicate) {
        errors.duplicate = `You already have a character called "${duplicate.characterName}" (level ${duplicate.level ?? 1}). `
            + "Names have to be unique, so rename or delete that one before reusing it here.";
    }
    return errors;
}
