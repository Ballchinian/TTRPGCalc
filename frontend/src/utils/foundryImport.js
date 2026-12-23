//Maps a Foundry VTT PF2e actor export (right-click actor -> Export Data -> .json) onto this app's
//character shape. Foundry ships final totals for AC, saves, perception and skills (used verbatim),
//but it computes attack bonuses per-strike rather than storing one number - so strHit/dexHit/intHit are
//derived from level + ability mod + a weapon proficiency the user picks in the import dialog. The
//result prefills the editable CharacterDesign form, so the user reviews every number before saving.
//The ranks behind those totals come across too, so the sheet's builder can take a stat over from
//the moment its number stops matching what a rank alone would give.

import {
    DERIVED_STAT_NAMES, SKILL_ABILITY, defaultArmour, deriveStat, emptyProficiencies, rankBonus, rankFromIndex,
} from "./proficiency";

const cap = (s) => {
    const t = String(s ?? "").trim();
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
};

//This app's skill name -> the keys Foundry might use (full names in v5+, three-letter abbreviations before that)
const SKILL_KEYS = {
    acrobatics: ["acrobatics", "acr"], arcana: ["arcana", "arc"], athletics: ["athletics", "ath"],
    crafting: ["crafting", "cra"], deception: ["deception", "dec"], diplomacy: ["diplomacy", "dip"],
    intimidation: ["intimidation", "itm"], medicine: ["medicine", "med"], nature: ["nature", "nat"],
    occultism: ["occultism", "occ"], performance: ["performance", "prf"], religion: ["religion", "rel"],
    society: ["society", "soc"], stealth: ["stealth", "ste"], survival: ["survival", "sur"], thievery: ["thievery", "thi"],
};

//Ability modifier: newer PF2e stores `.mod` directly; older stored a score in `.value`
function abilityMod(abilities, key) {
    const a = abilities?.[key];
    if (!a) return 0;
    if (typeof a.mod === "number") return a.mod;
    if (typeof a.value === "number") return Math.floor((a.value - 10) / 2);
    return 0;
}

function skillValue(skills, keys) {
    for (const k of keys) {
        const v = skills?.[k]?.value;
        if (typeof v === "number") return v;
    }
    return 0;
}

//Foundry stores a proficiency as its rank index (0 untrained to 4 legendary), on the same entry as
//the total. Nothing to read leaves the rank untrained, which is what an absent proficiency means.
function skillRank(skills, keys) {
    for (const k of keys) {
        const r = skills?.[k]?.rank;
        if (typeof r === "number") return rankFromIndex(r);
    }
    return "untrained";
}

//Foundry resistances/weaknesses are [{ type, value }]; immunities are [{ type }] (or bare strings)
const mapDmgList = (list) =>
    (Array.isArray(list) ? list : [])
        .map(e => ({ damageType: cap(e?.type), value: Number(e?.value) || 0 }))
        .filter(e => e.damageType);

//payload: the exported actor object (or a wrapper with `.actor`)
//options.martialRank: "untrained" | "trained" | "expert" | "master" | "legendary"
//Returns the shared import shape { characterName, flatStats, weapons, resistances, weaknesses, immunities, classOption }
export function parseFoundry(payload, options = {}) {
    const actor = payload?.system ? payload : (payload?.actor ?? payload);
    const system = actor?.system;
    if (!system || !system.abilities) {
        throw new Error("This doesn't look like a Foundry PF2e actor export (no system.abilities found).");
    }

    const attackRank = options.martialRank ?? "trained";
    const profBonus = rankBonus(attackRank);
    const level = Number(system.details?.level?.value) || 1;
    const strMod = abilityMod(system.abilities, "str");
    const dexMod = abilityMod(system.abilities, "dex");
    //Devise a Stratagem substitutes Intelligence into the attack roll, so the same formula fills it in
    const intMod = abilityMod(system.abilities, "int");
    //Attack total = ability mod + level + proficiency bonus (trained+); ability-only when untrained
    const deriveHit = (abMod) => (profBonus > 0 ? level + profBonus + abMod : abMod);

    const items = Array.isArray(actor.items) ? actor.items : [];
    //Spell DC from the first spellcasting entry, if any (martials have none -> 0)
    const caster = items.find(i => i.type === "spellcastingEntry");
    const casterDc = caster?.system?.spelldc?.value ?? caster?.system?.statistic?.dc?.value;

    const saves = system.saves || {};
    const skills = system.skills || {};

    //Foundry save/perception/skill totals already fold in the resilient rune, so it stays 0 here
    const flatStats = {
        ac: Number(system.attributes?.ac?.value) || 0,
        dc: typeof casterDc === "number" ? casterDc : 0,
        str: strMod,
        dex: dexMod,
        con: abilityMod(system.abilities, "con"),
        int: intMod,
        wis: abilityMod(system.abilities, "wis"),
        cha: abilityMod(system.abilities, "cha"),
        strHit: deriveHit(strMod),
        dexHit: deriveHit(dexMod),
        intHit: deriveHit(intMod),
        health: Number(system.attributes?.hp?.max) || 0,
        //Left out when the actor has none, so the sheet's default stands rather than an immobile 0
        ...(Number(system.attributes?.speed?.value) > 0 && { speed: Number(system.attributes.speed.value) }),
        resilient: 0,
        fortitude: Number(saves.fortitude?.value) || 0,
        reflex: Number(saves.reflex?.value) || 0,
        will: Number(saves.will?.value) || 0,
        skills: {
            perception: Number(system.perception?.value ?? system.attributes?.perception?.value) || 0,
            ...Object.fromEntries(Object.entries(SKILL_KEYS).map(([name, keys]) => [name, skillValue(skills, keys)])),
        },
    };

    const immunities = (Array.isArray(system.attributes?.immunities) ? system.attributes.immunities : [])
        .map(e => cap(typeof e === "string" ? e : e?.type))
        .filter(Boolean);

    //Class item -> this app's class-feature id when it is one of the supported combat classes (validated in the form)
    const classItem = items.find(i => i.type === "class");
    const feature = classItem ? String(classItem.name || "").trim().toLowerCase() : "";
    const classOption = feature ? { feature, config: {} } : null;

    /*
        The builder, as far as a Foundry export can fill it in. The ranks are all there, but the
        totals beside them already carry every item bonus and feat the actor has, which no rank can
        reproduce: so a stat becomes the builder's only where the two agree, and everything else
        keeps Foundry's number as a typed one. Armour is left empty for that reason too, since the
        export gives a finished AC rather than the pieces it was made from.
    */
    const proficiencies = emptyProficiencies();
    //Foundry works an attack bonus out per weapon rather than storing one, so the rank behind
    //strHit/dexHit/intHit is the one picked in the import dialog
    proficiencies.attack = attackRank;
    proficiencies.perception = typeof system.perception?.rank === "number"
        ? rankFromIndex(system.perception.rank)
        : rankFromIndex(system.attributes?.perception?.rank);
    ["fortitude", "reflex", "will"].forEach(save => { proficiencies[save] = rankFromIndex(saves[save]?.rank); });
    Object.keys(SKILL_ABILITY).forEach(skill => { proficiencies[skill] = skillRank(skills, SKILL_KEYS[skill]); });

    const dcAbility = caster?.system?.ability?.value || "cha";
    const armour = defaultArmour();
    const buildInput = { level, abilities: flatStats, proficiencies, dcAbility, armour };
    const importedStat = (name) => (name in flatStats.skills ? flatStats.skills[name] : flatStats[name]);
    const derivedStats = DERIVED_STAT_NAMES.filter(name => deriveStat(name, buildInput) === importedStat(name));

    return {
        characterName: actor.name || "Imported Character",
        builder: { proficiencies, dcAbility, armour, derivedStats },
        level,
        flatStats,
        //Foundry weapon items carry runes and traits this app does not map, so the arsenal is added by hand
        weapons: [],
        resistances: mapDmgList(system.attributes?.resistances),
        weaknesses: mapDmgList(system.attributes?.weaknesses),
        immunities,
        classOption,
    };
}
