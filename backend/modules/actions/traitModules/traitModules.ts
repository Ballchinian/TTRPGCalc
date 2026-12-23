import { DAMAGE_TYPES, ELEMENTAL_DAMAGE_TYPES } from "../../../data/damageTypes.ts";
import { RANGED_GROUPS } from "../../../data/weaponGroups.ts";
import type { Grip, Trait, TraitData } from "../../../types/action.ts";

//What an action's traits add up to
export interface TraitProfile {
    mapPenalty: number;
    countsAsAttack: boolean;
    critThreshold: number;
    finesse: boolean;
    ranged: boolean;
    thrown: boolean;
    propulsive: boolean;
    forceful: boolean;
    deadlyDie: number | null;
    fatalDie: number | null;
    fatalAimDie: number | null;
    twoHandDie: number | null;
    storedGrip: Grip | null;
    joustingDie: number | null;
    incapacitation: boolean;
    fortune: boolean;
    misfortune: boolean;
    versatileDamageType?: string;
    elementalDamage?: TraitData;
}

export interface TraitField {
    key: keyof TraitData;
    type: "select" | "text" | "number";
    label: string;
    options?: readonly string[];
    placeholder?: string;
    validateAs?: "dmgDie";
    min?: number;
    max?: number;
}

export interface TraitModule {
    label: string;
    render: { fields: TraitField[] } | null;
    effects: Record<string, boolean | number>;
    resolve: (profile: TraitProfile, data?: TraitData) => void;
}

/*
    Grip the Strike is made with. The prompt asks per Strike (PF2e picks the grip each time), so this
    is not stored on the weapon; TWO_HANDED_LEGACY is the value weapons built before that prompt
    carry in trait.data.wielded, kept only to seed the prompt and the no-choice fallback.
*/
export const GRIP_ONE_HAND = "one";
export const GRIP_TWO_HANDS = "two";
const TWO_HANDED_LEGACY = "Two hands";

//"d8" -> 8, for the die-valued traits. null for anything that is not a die string.
const dieFaces = (die: string | undefined) => {
    const faces = Number(String(die ?? "").replace(/^d/i, ""));
    return Number.isFinite(faces) && faces > 0 ? faces : null;
};

export const traitModules: Record<string, TraitModule> = {
    attack: {
        label: "Attack",
        render: null,
        effects: { countsAsAttack: true },
        resolve: (profile) => { profile.countsAsAttack = true; },
    },
    agile: {
        label: "Agile",
        render: null,
        effects: { mapPenalty: 4 },
        resolve: (profile) => { profile.mapPenalty = 4; },
    },
    finesse: {
        label: "Finesse",
        render: null,
        effects: { finesse: true },
        resolve: (profile) => { profile.finesse = true; },
    },
    ranged: {
        label: "Ranged",
        render: null,
        effects: { ranged: true },
        resolve: (profile) => { profile.ranged = true; },
    },
    //Both change how much Strength reaches a ranged weapon's damage: thrown all of it, propulsive half
    thrown: {
        label: "Thrown",
        render: null,
        effects: { thrown: true },
        resolve: (profile) => { profile.thrown = true; },
    },
    propulsive: {
        label: "Propulsive",
        render: null,
        effects: { propulsive: true },
        resolve: (profile) => { profile.propulsive = true; },
    },
    //heavy and light are armour and shield terms, not weapon traits, so they are gone entirely.
    //reach is a real weapon trait but nothing reads a range, so it lives in the inert TRAIT_CATALOG.
    fortune: {
        label: "Fortune",
        render: null,
        effects: { fortune: true },
        resolve: (profile) => { profile.fortune = true; },
    },
    misfortune: {
        label: "Misfortune",
        render: null,
        effects: { misfortune: true },
        resolve: (profile) => { profile.misfortune = true; },
    },
    incapacitation: {
        label: "Incapacitation",
        render: null,
        effects: { incapacitation: true },
        resolve: (profile) => { profile.incapacitation = true; },
    },
    //Marker traits used by condition interactions (e.g. grabbed forces a flat check on manipulate actions).
    //No effect on the action's own profile; the interaction lives on the condition (see classFeatures-style
    //traitFlatCheck on effect modules).
    manipulate: {
        label: "Manipulate",
        render: null,
        effects: {},
        resolve: () => {},
    },
    concentrate: {
        label: "Concentrate",
        render: null,
        effects: {},
        resolve: () => {},
    },
    //Marker traits (no profile effect) - let condition/effect interactions match on actions and surface
    //in the trait editors. The frontend trait catalog (traitCatalog.js) adds many more inert names.
    auditory:  { label: "Auditory",  render: null, effects: {}, resolve: () => {} },
    barbarian: { label: "Barbarian", render: null, effects: {}, resolve: () => {} },
    emotion:   { label: "Emotion",   render: null, effects: {}, resolve: () => {} },
    fear:      { label: "Fear",      render: null, effects: {}, resolve: () => {} },
    linguistic:{ label: "Linguistic",render: null, effects: {}, resolve: () => {} },
    mental:    { label: "Mental",    render: null, effects: {}, resolve: () => {} },
    rage:      { label: "Rage",      render: null, effects: {}, resolve: () => {} },
    stance:    { label: "Stance",    render: null, effects: {}, resolve: () => {} },
    flourish:  { label: "Flourish",  render: null, effects: {}, resolve: () => {} },
    versatile: {
        label: "Versatile",
        render: { fields: [
            { key: "damageType", type: "select", label: "Alternate Damage Type", options: DAMAGE_TYPES }
        ]},
        effects: {},
        resolve: (profile, data) => { if (data?.damageType) profile.versatileDamageType = data.damageType; },
    },
    elementalDamage: {
        label: "Elemental Damage",
        render: { fields: [
            { key: "element", type: "select", label: "Element", options: ELEMENTAL_DAMAGE_TYPES },
            { key: "diceRolled", type: "text", label: "Damage Die", placeholder: "e.g. 1d6", validateAs: "dmgDie" }
        ]},
        effects: {},
        resolve: (profile, data) => { if (data?.element) profile.elementalDamage = data; },
    },
    keen: {
        label: "Keen",
        render: { fields: [
            { key: "threshold", type: "number", label: "Crit Threshold", min: 19, max: 20 }
        ]},
        effects: {},
        //profileDefaults.critThreshold = 20 is the authoritative fallback: only override when a value was stored
        resolve: (profile, data) => { if (data?.threshold != null) profile.critThreshold = data.threshold; },
    },
    //Die-valued weapon traits. PF2e writes these as a die size (e.g. "deadly d8"); the editor prompts
    //for that die and stores it in trait.data. The three that resolve are read in formatAction.
    deadly: {
        label: "Deadly",
        render: { fields: [{ key: "die", type: "select", label: "Deadly Die", options: ["d6", "d8", "d10", "d12"] }] },
        effects: { deadly: true },
        resolve: (profile, data) => { profile.deadlyDie = dieFaces(data?.die) ?? profile.deadlyDie; },
    },
    fatal: {
        label: "Fatal",
        render: { fields: [{ key: "die", type: "select", label: "Fatal Die", options: ["d8", "d10", "d12"] }] },
        effects: { fatal: true },
        resolve: (profile, data) => { profile.fatalDie = dieFaces(data?.die) ?? profile.fatalDie; },
    },
    //Fatal, but only on a Strike fired with two hands: the grip decides whether the die applies
    "fatal-aim": {
        label: "Fatal Aim",
        render: { fields: [{ key: "die", type: "select", label: "Fatal Die", options: ["d8", "d10", "d12"] }] },
        effects: { fatalAim: true },
        resolve: (profile, data) => { profile.fatalAimDie = dieFaces(data?.die) ?? profile.fatalAimDie; },
    },
    /*
        The die a two-handed grip swings. Which grip this Strike uses is asked at confirm time, not
        read from here, so one weapon entry covers both hands.
    */
    "two-hand": {
        label: "Two-Hand",
        render: { fields: [
            { key: "die", type: "select", label: "Two-Handed Die", options: ["d6", "d8", "d10", "d12"] },
        ]},
        effects: { twoHand: true },
        resolve: (profile, data) => {
            profile.twoHandDie = dieFaces(data?.die) ?? profile.twoHandDie;
            //Seeds the prompt for weapons saved back when the grip lived on the weapon
            if (data?.wielded) profile.storedGrip = data.wielded === TWO_HANDED_LEGACY ? GRIP_TWO_HANDS : GRIP_ONE_HAND;
        },
    },
    //Momentum: the damage bonus grows with each Strike of the turn, counted in formatAction
    forceful: {
        label: "Forceful",
        render: null,
        effects: { forceful: true },
        resolve: (profile) => { profile.forceful = true; },
    },
    /*
        Nothing here has a position, so the 10 feet of movement the extra die is bought with is asked
        for at confirm time instead of read off a board (see AttackOptionsModal).
    */
    jousting: {
        label: "Jousting",
        render: { fields: [{ key: "die", type: "select", label: "Jousting Die", options: ["d6", "d8"] }] },
        effects: { jousting: true },
        resolve: (profile, data) => { profile.joustingDie = dieFaces(data?.die) ?? profile.joustingDie; },
    },
};

export const DEFAULT_MAP_PENALTY = 5;
const profileDefaults: TraitProfile = { mapPenalty: DEFAULT_MAP_PENALTY, countsAsAttack: false, critThreshold: 20, finesse: false, ranged: false, thrown: false, propulsive: false, forceful: false, deadlyDie: null, fatalDie: null, fatalAimDie: null, twoHandDie: null, storedGrip: null, joustingDie: null, incapacitation: false, fortune: false, misfortune: false };

/*
    The weapon group is the second half of the melee/ranged question: every class-feature filter
    reads RANGED_GROUPS, so a hand-built bow with no ranged trait would otherwise take Strength to
    its damage and roll strHit here while Rage correctly declined to apply to it.
*/
export const buildTraitProfile = (traits: Trait[] = [], group = ""): TraitProfile => {
    const profile = { ...profileDefaults };
    traits.forEach(t => traitModules[t.name]?.resolve?.(profile, t.data));
    if (RANGED_GROUPS.has(group)) profile.ranged = true;
    return profile;
};
