import { RANGED_GROUPS } from "./weaponGroups";

//Frontend mirror of backend/data/classFeatures.js - drives the Character Design "Class Option" card
//and the confirm-time strike-rider modal. Keep the two files in sync (same shape; the backend copy
//additionally resolves the injected damage). See that file for the full rationale.
export const CLASS_FEATURES = {
    swashbuckler: {
        label: "Swashbuckler",
        //Every style gains panache from Tumble Through, on top of the actions its own style grants
        bravadoActions: ["Tumble Through"],
        styles: {
            rascal:       { label: "Rascal",       bravadoActions: ["Dirty Trick"] },
            braggart:     { label: "Braggart",     bravadoActions: ["Demoralize"] },
            gymnast:      { label: "Gymnast",      bravadoActions: ["Grapple", "Trip", "Shove", "Reposition"] },
            fencer:       { label: "Fencer",       bravadoActions: ["Feint", "Create a Diversion"] },
            battledancer: { label: "Battledancer", bravadoActions: ["Perform"] },
            wit:          { label: "Wit",          bravadoActions: ["Bon Mot"] },
        },
        configFields: [
            { key: "preciseStrike", label: "Precise Strike (precision dmg)", type: "number", default: 2 },
            { key: "finisherDice",  label: "Finisher dice",                  type: "dmgDie", default: "2d6" },
        ],
        strikeRider: {
            requiresCondition: "panache",
            weaponFilter: [
                { traitsAny: ["agile", "finesse"], melee: true },
                { group: "brawling", traitsAny: ["agile", "finesse"] },
            ],
            options: [
                { id: "preciseStrike", label: "Precise Strike",          default: true, requiresCondition: "panache" },
                { id: "normal",        label: "Normal" },
                { id: "finisher",      label: "Precise Strike Finisher", consumesCondition: "panache", requiresCondition: "panache" },
            ],
        },
    },
    barbarian: {
        label: "Barbarian",
        grantsActions: ["Rage"],
        configFields: [
            { key: "rageDamage", label: "Rage damage (melee/unarmed)", type: "number", default: 2 },
            { key: "rageTempHP", label: "Rage temporary HP",           type: "number", default: 12 },
        ],
    },
    //These classes use backend-only autoRiders/conditions for their Strike damage; the frontend mirror
    //only needs the config fields (for Character Design) and grantsActions (for getFeatureActions).
    rogue: {
        label: "Rogue",
        configFields: [
            { key: "sneakDice", label: "Sneak Attack dice", type: "dmgDie", default: "1d6" },
        ],
    },
    thaumaturge: {
        label: "Thaumaturge",
        grantsActions: ["Exploit Vulnerability"],
        focusPoints: 1,
        configFields: [
            { key: "exploitDamage", label: "Exploit Vulnerability damage", type: "number", default: 2 },
        ],
    },
    ranger: {
        label: "Ranger",
        grantsActions: ["Hunt Prey"],
        configFields: [
            { key: "precisionDie", label: "Precision edge dice", type: "dmgDie", default: "1d8" },
        ],
    },
    investigator: {
        label: "Investigator",
        grantsActions: ["Devise a Stratagem"],
        configFields: [
            { key: "strategicDice", label: "Strategic Strike dice (d6)", type: "number", default: 1 },
        ],
    },
    inventor: {
        label: "Inventor",
        grantsActions: ["Overdrive"],
        configFields: [
            { key: "overdriveDamage", label: "Overdrive damage", type: "number", default: 2 },
        ],
    },
    magus: {
        label: "Magus",
        grantsActions: ["Arcane Cascade"],
        focusPoints: 1,
        configFields: [
            { key: "cascadeDamage", label: "Arcane Cascade damage", type: "number", default: 1 },
            //optionsFrom names a list the app already serves (gameDataStore.damageTypes), so the
            //choices stay the backend's rather than a second copy of them here.
            { key: "cascadeDamageType", label: "Arcane Cascade damage type", type: "select", optionsFrom: "damageTypes", default: "Force" },
        ],
    },
    bard: {
        label: "Bard",
        grantsActions: ["Courageous Anthem"],
        focusPoints: 1,
    },
    alchemist: {
        label: "Alchemist",
        grantsActions: ["Drink a Mutagen"],
        configFields: [
            { key: "mutagenDamage", label: "Mutagen melee damage", type: "number", default: 2 },
        ],
    },
    champion: {
        label: "Champion",
        grantsActions: ["Lay on Hands"],
        focusPoints: 1,
        configFields: [
            { key: "layOnHandsHeal", label: "Lay on Hands healing", type: "number", default: 6 },
        ],
    },
    cleric: {
        label: "Cleric",
        grantsActions: ["Divine Font Heal"],
        focusPoints: 1,
        configFields: [
            //A two-action Heal is 1d8 + 8 at rank 1, and grows by 1d8 + 8 per rank
            { key: "fontHealDice", label: "Font Heal dice (2 actions)", type: "dmgDie", default: "1d8+8" },
        ],
    },
    druid: {
        label: "Druid",
        grantsActions: ["Tempest Surge"],
        focusPoints: 1,
        configFields: [
            { key: "surgeDice", label: "Tempest Surge dice", type: "dmgDie", default: "1d12" },
        ],
    },
    fighter: {
        label: "Fighter",
        //Stored key and option id keep the pre-remaster "powerAttack" spelling so saved characters still read
        configFields: [
            { key: "powerAttackDice", label: "Vicious Swing extra dice", type: "dmgDie", default: "1d8" },
        ],
        //The only rider here with nothing gating it, so both options are always offered
        strikeRider: {
            weaponFilter: [{ melee: true }],
            options: [
                { id: "normal", label: "Normal", default: true },
                //Counts as two attacks for MAP, charged by the resolver, and two of the turn's actions
                { id: "powerAttack", label: "Vicious Swing (2 actions)", mapCost: 2, actionCost: 2, oncePerTurnTrait: "flourish" },
            ],
        },
    },
    gunslinger: {
        label: "Gunslinger",
        configFields: [
            { key: "singularExpertise", label: "Singular Expertise damage", type: "number", default: 1 },
        ],
    },
    kineticist: {
        label: "Kineticist",
        grantsActions: ["Elemental Blast"],
        configFields: [
            { key: "blastDice", label: "Elemental Blast dice", type: "dmgDie", default: "1d8" },
            { key: "blastElement", label: "Blast element", type: "text", default: "fire" },
        ],
    },
    monk: {
        label: "Monk",
        //The stored config key keeps the pre-remaster "kiStrike" spelling so saved characters still read
        grantsActions: ["Inner Upheaval"],
        focusPoints: 1,
        configFields: [
            { key: "kiStrikeDice", label: "Inner Upheaval dice (d6)", type: "number", default: 1 },
        ],
    },
    //Nothing beyond a focus pool: their signature is the spell list, built in the spell editor
    oracle:   { label: "Oracle",   focusPoints: 1 },
    psychic:  { label: "Psychic",  focusPoints: 1 },
    sorcerer: { label: "Sorcerer", focusPoints: 1 },
    summoner: { label: "Summoner", focusPoints: 1 },
    witch:    { label: "Witch",    focusPoints: 1 },
    wizard:   { label: "Wizard",   focusPoints: 1 },
};

//Focus points the feature comes with, used to seed a new character's pool
export const featureFocusPoints = (featureId) => CLASS_FEATURES[featureId]?.focusPoints ?? 0;

const featureOf = (classOption) => (classOption?.feature ? CLASS_FEATURES[classOption.feature] : null);

export const getFeatureConfigFields = (featureId) => CLASS_FEATURES[featureId]?.configFields ?? [];
export const getStrikeRider = (classOption) => featureOf(classOption)?.strikeRider ?? null;

//Names of feature/style actions this character gains (Barbarian Rage, Rascal Dirty Trick/Tumble
//Through, ...). The action panel merges these into the list and dedupes against the global actions.
export function getFeatureActions(classOption) {
    const f = featureOf(classOption);
    if (!f) return [];
    //Feature-level bravado actions belong to every style (Tumble Through), then the style's own
    const fromStyle = (f.styles && classOption?.style)
        ? [...(f.bravadoActions ?? []), ...(f.styles[classOption.style]?.bravadoActions ?? [])]
        : [];
    return [...new Set([...(f.grantsActions ?? []), ...fromStyle])];
}

function weaponMatchesClause(clause, weapon) {
    const group = weapon?.group ?? "";
    const traitNames = (weapon?.traits ?? []).map(t => t.name);
    if (clause.melee && RANGED_GROUPS.has(group)) return false;
    if (clause.ranged && !RANGED_GROUPS.has(group)) return false;
    if (clause.group && group !== clause.group) return false;
    if (clause.traitsAny && !clause.traitsAny.some(t => traitNames.includes(t))) return false;
    return true;
}

export const weaponMatchesFilter = (rider, weapon) =>
    (rider?.weaponFilter ?? []).some(clause => weaponMatchesClause(clause, weapon));

/*
    The per-turn ledger a once-per-turn trait is recorded in. spentRiders already holds the rider ids
    a landed Strike has used up and is cleared at the start of a turn, so a trait rides along in the
    same list under a prefix that no rider id can collide with.
*/
export const traitSpendKey = (trait) => `trait:${trait}`;

//Why a shown option cannot be picked, for the modal to say out loud rather than silently drop it
const spentReasonFor = (option, actor) =>
    option.oncePerTurnTrait && (actor?.spentRiders ?? []).includes(traitSpendKey(option.oncePerTurnTrait))
        ? `already taken this turn: one ${option.oncePerTurnTrait} action per turn`
        : null;

//Returns the rider only when the actor can actually make a choice with it: the weapon qualifies AND
//at least two options are currently available. An option is available when it has no requiresCondition
//or the actor has that condition (e.g. panache). Without panache the only option left is the plain
//Strike, so there's nothing to choose - we return null and the action resolves without a prompt.
//Returns the narrowed rider (available options only) so the modal never shows an unpickable choice.
//An option already spent this turn stays in the list, greyed out with its reason: dropping it would
//answer "where did Vicious Swing go" with nothing at all.
export function getEligibleStrikeRider(actor, weapon) {
    const rider = getStrikeRider(actor?.classOption);
    if (!rider || !weapon) return null;
    if (!weaponMatchesFilter(rider, weapon)) return null;
    //A two-action Strike can only be the opening one, so later swings are not asked about
    if (rider.onlyFirstAttack && (actor?.mapAttacks ?? 0) > 0) return null;
    const actorConditions = (actor?.effects ?? []).map(e => e.slug);
    const available = rider.options
        .filter(o => !o.requiresCondition || actorConditions.includes(o.requiresCondition))
        .map(o => {
            const spentReason = spentReasonFor(o, actor);
            return spentReason ? { ...o, spentReason } : o;
        });
    if (available.length < 2) return null;
    return { ...rider, options: available };
}
