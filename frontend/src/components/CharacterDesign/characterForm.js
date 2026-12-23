import { CLASS_FEATURES, getFeatureConfigFields } from "../../data/classFeatures";
import { ABILITIES, DERIVED_STATS, NO_DEX_CAP, defaultArmour, emptyProficiencies } from "../../utils/proficiency";
import parseDmgDie from "../ActionBuilder/utill/parseDmgDie";

//The Speed most PF2e ancestries walk at; the sheet starts here rather than at an immobile 0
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

/*
    The builder's own values off a saved sheet. A sheet saved before the builder existed carries
    none, which reads as "the builder owns nothing": every stat it could work out stays exactly as
    typed until the user hands one over, so no saved character's numbers move on a visit.
*/
export const loadBuilder = (stored) => ({
    proficiencies: { ...emptyProficiencies(), ...(stored?.proficiencies ?? {}) },
    dcAbility: stored?.dcAbility ?? "cha",
    armour: { ...defaultArmour(), ...(stored?.armour ?? {}) },
    derivedStats: (stored?.derivedStats ?? []).filter(name => name in DERIVED_STATS),
});

//A dmgDie config field stores {numRolled,diceRolled} but the form edits an "XdY" string
const dmgDieToString = (d) => (d && d.numRolled ? `${d.numRolled}d${d.diceRolled}` : "");

const configFieldValue = (field, stored) => {
    if (field.type === "dmgDie") return stored ? dmgDieToString(stored) : (field.default ?? "");
    if (field.type === "text" || field.type === "select") return stored ?? field.default ?? "";
    return stored ?? field.default ?? 0;
};

export const buildClassConfig = (featureId, stored = {}) => Object.fromEntries(
    getFeatureConfigFields(featureId).map(f => [f.key, configFieldValue(f, stored[f.key])])
);

//The form keeps stats flat for simple inputs; the stored model is namespaced (Foundry-aligned:
//attributes / saves / perception / skills). Map between the two only at the load/save boundary.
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

//The class option as form values, or nothing for a feature this app does not model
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

function buildClassOption({ classFeature, classStyle, classConfig }) {
    if (!classFeature) return null;
    const config = {};
    getFeatureConfigFields(classFeature).forEach(f => {
        const v = classConfig[f.key];
        if (f.type === "dmgDie") {
            const parsed = parseDmgDie(String(v ?? ""));
            if (!parsed.errors) config[f.key] = { numRolled: parsed.numRolled, diceRolled: parsed.diceRolled };
        } else if (f.type === "text") {
            //A word, e.g. a kineticist's element; a number cast would flatten it to 0
            config[f.key] = String(v ?? f.default ?? "").trim().toLowerCase();
        } else if (f.type === "select") {
            //Stored as picked, so the option list the form offers matches the value back exactly
            config[f.key] = String(v ?? f.default ?? "").trim();
        } else {
            config[f.key] = Number(v) || 0;
        }
    });
    return { feature: classFeature, style: classStyle || undefined, config };
}

//The one PUT/POST body, so the auto-save can tell an untouched sheet by comparing two of them
export function buildCharacterPayload(src) {
    return {
        characterName: src.characterName,
        //Clamped to the PF2e range; a blank field falls back to 1 rather than 0, which is a real level
        level: Math.max(-1, Math.min(25, Number(src.level) || 1)),
        stats: toNamespacedStats(src.characterStats),
        image: src.imgUrl,
        resistances: src.resistances,
        weaknesses: src.weaknesses,
        immunities: src.immunities,
        classOption: buildClassOption(src),
        //What the builder was told. The totals it worked out are already in stats above; this is
        //kept so the next edit rebuilds them instead of leaving the numbers to be retyped.
        builder: {
            proficiencies: src.proficiencies,
            dcAbility: src.dcAbility,
            //Clamped to what the model accepts: a typed armour bonus outside it would fail validation
            //and take the whole save down with it
            armour: {
                bonus: Math.max(0, Math.min(20, Number(src.armour.bonus) || 0)),
                dexCap: Number.isFinite(Number(src.armour.dexCap))
                    ? Math.max(0, Math.min(NO_DEX_CAP, Number(src.armour.dexCap)))
                    : NO_DEX_CAP,
            },
            derivedStats: src.derivedStats,
        },
        resources: src.resources,
    };
}

const sameName = (a, b) => a?.toLowerCase() === b.trim().toLowerCase();
const findDuplicate = ({ characterName, characterStorage }, characterID) =>
    (characterStorage ?? []).find(c => c && c._id !== characterID && sameName(c.characterName, characterName));
const notNumeric = (value) => value === "" || isNaN(value);

//Field name to message, empty when the sheet can be saved
export function findFormErrors(src, characterID) {
    const errors = {};
    const { skills, ...stats } = src.characterStats;
    Object.entries({ ...stats, ...skills }).forEach(([key, value]) => {
        if (notNumeric(value)) errors[key] = `${key} must be a number!`;
    });
    if (!src.characterName || src.characterName.trim() === "") {
        errors.characterName = "Character name is required.";
        return errors;
    }
    //Names are unique across the whole roster, so the message says which character is in the way
    const duplicate = findDuplicate(src, characterID);
    if (duplicate) {
        errors.duplicate = `You already have a character called "${duplicate.characterName}" (level ${duplicate.level ?? 1}). `
            + "Names have to be unique, so rename or delete that one before reusing it here.";
    }
    return errors;
}
