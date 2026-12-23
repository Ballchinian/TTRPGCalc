import { isRollable } from "../utility/diceUtils.ts";
import { RANGED_GROUPS } from "./weaponGroups.ts";
import type { ActionModule } from "../types/action.ts";
import type {
    AutoRider, ClassFeature, ClassOption, ConfigField, GrantOnOutcome, RiderDamage, RiderOption, StrikeRider, WeaponClause,
    WeaponFilter,
} from "../types/classFeature.ts";

type MaybeClass = ClassOption | null | undefined;
type StrikeWeapon = Pick<ActionModule, "group" | "traits">;

//Declarative registry of optional class abilities a character can take. Each entry describes
//everything the resolver and UI need, so adding a new class (e.g. rogue sneak attack, barbarian
//rage) is mostly a data entry rather than new plumbing. Two pipelines consume this (see
//modules/classFeatures/classFeatureResolution.ts):
//  - grantOnOutcome: a bravado/skill action that, on the listed outcomes, grants a condition.
//  - strikeRider:    conditional bonus ("precision") damage gated by a condition + a weapon filter,
//                    chosen at confirm-time. `consumesCondition` removes the resource (e.g. finisher).
export const CLASS_FEATURES: Record<string, ClassFeature> = {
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
        grantOnOutcome: {
            outcomes: ["success", "criticalSuccess"],
            condition: "panache",
            target: "activeActor",
            duration: { type: "manual" },
        },
        strikeRider: {
            requiresCondition: "panache",
            //Any matching clause qualifies the weapon (agile/finesse melee, or agile/finesse unarmed)
            weaponFilter: [
                { traitsAny: ["agile", "finesse"], melee: true },
                { group: "brawling", traitsAny: ["agile", "finesse"] },
            ],
            /*
                requiresCondition sits on the option as well as on the rider: the rider-level gate is
                what the injector reads, and the per-option one is what eligibility reads to decide
                whether there is a choice left to put to anyone. Without panache only Normal survives,
                which is not a choice, so no prompt is raised at all.
            */
            options: [
                { id: "preciseStrike", label: "Precise Strike",          default: true, requiresCondition: "panache", damage: { from: "preciseStrike", kind: "flat" } },
                { id: "normal",        label: "Normal",                  damage: null },
                { id: "finisher",      label: "Precise Strike Finisher", requiresCondition: "panache", damage: { from: "finisherDice", kind: "dice" }, consumesCondition: "panache" },
            ],
        },
    },
    barbarian: {
        label: "Barbarian",
        //Grants the Rage action (self-buff: temp HP + the rage Strike-damage condition). Config drives
        //the per-character numbers, hydrated into the action at resolution via "$key" tokens.
        grantsActions: ["Rage"],
        configFields: [
            { key: "rageDamage", label: "Rage damage (melee/unarmed)", type: "number", default: 2 },
            { key: "rageTempHP", label: "Rage temporary HP",           type: "number", default: 12 },
        ],
    },
    rogue: {
        label: "Rogue",
        //Sneak Attack: precision dice vs an off-guard target, with an agile/finesse melee or unarmed
        //weapon or any ranged weapon. Passive (no granted action) - an autoRider gated by the target.
        configFields: [
            { key: "sneakDice", label: "Sneak Attack dice", type: "dmgDie", default: "1d6" },
        ],
        autoRiders: [
            {
                id: "sneakAttack",
                label: "Sneak Attack",
                requiresTargetCondition: "off-guard",
                weaponFilter: [
                    { traitsAny: ["agile", "finesse"], melee: true },
                    { ranged: true },
                ],
                damage: { from: "sneakDice", kind: "dice" },
                category: "precision",
            },
        ],
    },
    thaumaturge: {
        label: "Thaumaturge",
        grantsActions: ["Exploit Vulnerability"],
        focusPoints: 1,
        configFields: [
            { key: "exploitDamage", label: "Exploit Vulnerability damage", type: "number", default: 2 },
        ],
        autoRiders: [
            {
                id: "exploit",
                label: "Exploit Vulnerability",
                requiresTargetCondition: "exploited-vulnerability",
                weaponFilter: "allStrikes",
                damage: { from: "exploitDamage", kind: "flat" },
                category: "untyped",
            },
        ],
    },
    ranger: {
        label: "Ranger",
        grantsActions: ["Hunt Prey"],
        //Only the Precision hunter's edge is modeled: extra damage the first time you hit prey each turn.
        configFields: [
            { key: "precisionDie", label: "Precision edge dice", type: "dmgDie", default: "1d8" },
        ],
        autoRiders: [
            {
                id: "precisionEdge",
                label: "Precision",
                requiresTargetCondition: "hunted-prey",
                weaponFilter: "allStrikes",
                //"The first time you hit", so a missed opening Strike keeps the die for the next one
                oncePerTurnOnHit: true,
                damage: { from: "precisionDie", kind: "dice" },
                category: "precision",
            },
        ],
    },
    investigator: {
        label: "Investigator",
        //Devise a Stratagem applies the `devised` effect (precision d6s on your next Strike).
        grantsActions: ["Devise a Stratagem"],
        configFields: [
            { key: "strategicDice", label: "Strategic Strike dice (d6)", type: "number", default: 1 },
        ],
    },
    inventor: {
        label: "Inventor",
        //Overdrive applies the `overdrive` effect (extra Strike damage).
        grantsActions: ["Overdrive"],
        configFields: [
            { key: "overdriveDamage", label: "Overdrive damage", type: "number", default: 2 },
        ],
    },
    magus: {
        label: "Magus",
        //Arcane Cascade applies the `arcane-cascade` stance (extra Strike damage).
        grantsActions: ["Arcane Cascade"],
        focusPoints: 1,
        configFields: [
            { key: "cascadeDamage", label: "Arcane Cascade damage", type: "number", default: 1 },
            //PF2e takes the type from the most recent spell cast. No spell history is kept, so it is
            //named here instead, and force stands for the stance entered with no spell behind it.
            { key: "cascadeDamageType", label: "Arcane Cascade damage type", type: "select", optionsFrom: "damageTypes", default: "Force" },
        ],
    },
    bard: {
        label: "Bard",
        //Courageous Anthem applies inspired-courage (+1 status attack & +1 status Strike damage) to allies.
        grantsActions: ["Courageous Anthem"],
        focusPoints: 1,
    },
    alchemist: {
        label: "Alchemist",
        //A bestial mutagen: melee damage bought with AC, which is a trade worth measuring.
        grantsActions: ["Drink a Mutagen"],
        configFields: [
            { key: "mutagenDamage", label: "Mutagen melee damage", type: "number", default: 2 },
        ],
    },
    champion: {
        label: "Champion",
        //Lay on Hands: the focus heal, plus the +2 status AC it leaves behind for a round.
        grantsActions: ["Lay on Hands"],
        focusPoints: 1,
        configFields: [
            { key: "layOnHandsHeal", label: "Lay on Hands healing", type: "number", default: 6 },
        ],
    },
    cleric: {
        label: "Cleric",
        //The divine font's extra Heals, which is what a cleric spends most rounds on.
        grantsActions: ["Divine Font Heal"],
        focusPoints: 1,
        configFields: [
            //A two-action Heal is 1d8 + 8 at rank 1, and grows by 1d8 + 8 per rank
            { key: "fontHealDice", label: "Font Heal dice (2 actions)", type: "dmgDie", default: "1d8+8" },
        ],
    },
    druid: {
        label: "Druid",
        //Tempest Surge, the storm order's focus spell. Other orders build theirs in the spell editor.
        grantsActions: ["Tempest Surge"],
        focusPoints: 1,
        configFields: [
            { key: "surgeDice", label: "Tempest Surge dice", type: "dmgDie", default: "1d12" },
        ],
    },
    fighter: {
        label: "Fighter",
        //Vicious Swing: the one Strike choice a fighter makes, and the only rider here gated by nothing.
        //Stored key and option id keep the pre-remaster "powerAttack" spelling so saved characters still read.
        configFields: [
            { key: "powerAttackDice", label: "Vicious Swing extra dice", type: "dmgDie", default: "1d8" },
        ],
        strikeRider: {
            weaponFilter: [{ melee: true }],
            options: [
                { id: "normal", label: "Normal", default: true, damage: null },
                /*
                    Counts as two attacks for MAP, so a third action after it swings at the -10 slot,
                    and costs two of the turn's three actions rather than the Strike's one. actionCost
                    and oncePerTurnTrait (PF2e allows one flourish action a turn) are both spent by the
                    frontend, which is where the action economy lives.
                */
                { id: "powerAttack", label: "Vicious Swing (2 actions)", mapCost: 2, actionCost: 2, oncePerTurnTrait: "flourish", damage: { from: "powerAttackDice", kind: "dice" }, category: "untyped" },
            ],
        },
    },
    gunslinger: {
        label: "Gunslinger",
        //Singular Expertise: a flat circumstance bonus on every shot, with no condition to set up.
        configFields: [
            { key: "singularExpertise", label: "Singular Expertise damage", type: "number", default: 1 },
        ],
        autoRiders: [
            {
                id: "singularExpertise",
                label: "Singular Expertise",
                weaponFilter: [{ group: "firearm" }, { group: "crossbow" }],
                damage: { from: "singularExpertise", kind: "flat" },
                category: "untyped",
                damageType: "same",
            },
        ],
    },
    kineticist: {
        label: "Kineticist",
        //Elemental Blast, the one impulse every kineticist has. Anything with more to it is a spell.
        grantsActions: ["Elemental Blast"],
        configFields: [
            { key: "blastDice", label: "Elemental Blast dice", type: "dmgDie", default: "1d8" },
            { key: "blastElement", label: "Blast element", type: "text", default: "fire" },
        ],
    },
    monk: {
        label: "Monk",
        //Inner Upheaval: +1 status to the attack and extra dice, both spent by one Strike this turn.
        //The stored config key keeps the pre-remaster "kiStrike" spelling so saved characters still read.
        grantsActions: ["Inner Upheaval"],
        focusPoints: 1,
        configFields: [
            { key: "kiStrikeDice", label: "Inner Upheaval dice (d6)", type: "number", default: 1 },
        ],
    },
    /*
        These classes need nothing beyond a focus pool. Their signature is the spell list, which is
        already built in the spell editor, so a granted action here would be an invented one. The
        summoner's eidolon is added as a second character rather than modelled as part of them.
    */
    oracle:   { label: "Oracle",   focusPoints: 1 },
    psychic:  { label: "Psychic",  focusPoints: 1 },
    sorcerer: { label: "Sorcerer", focusPoints: 1 },
    summoner: { label: "Summoner", focusPoints: 1 },
    witch:    { label: "Witch",    focusPoints: 1 },
    wizard:   { label: "Wizard",   focusPoints: 1 },
};

//Focus points the feature comes with, used to seed a new character's pool
export const featureFocusPoints = (featureId: string): number => CLASS_FEATURES[featureId]?.focusPoints ?? 0;

//The per-character numbers a feature needs typed in, which the character sheet renders as fields
export const getFeatureConfigFields = (featureId: string): ConfigField[] => CLASS_FEATURES[featureId]?.configFields ?? [];

const featureOf = (classOption: MaybeClass) => (classOption?.feature ? CLASS_FEATURES[classOption.feature] : null);

//Bravado actions for the character's chosen feature + style
export function getBravadoActions(classOption: MaybeClass): string[] {
    const f = featureOf(classOption);
    if (!f?.styles || !classOption?.style) return [];
    //Feature-level bravado actions belong to every style (Tumble Through), then the style's own
    return [...new Set([...(f.bravadoActions ?? []), ...(f.styles[classOption.style]?.bravadoActions ?? [])])];
}

//All actions the character's feature/style grants beyond the global actions: feature-level
//grantsActions (e.g. Barbarian Rage) plus the bravado actions of the chosen style and of the
//feature itself (e.g. Rascal -> Dirty Trick, and Tumble Through for any style). Global bravado
//actions (Grapple/Trip/Demoralize) are included here but are already available to everyone, so the
//frontend dedupes them against the global list.
export function getFeatureActions(classOption: MaybeClass): string[] {
    const f = featureOf(classOption);
    if (!f) return [];
    return [...new Set([...(f.grantsActions ?? []), ...getBravadoActions(classOption)])];
}

//Server-side gate: true if the actor's class option grants the named feature action
export function actorHasFeatureAction(classOption: MaybeClass, actionName: string): boolean {
    return getFeatureActions(classOption).includes(actionName);
}

//The grant spec to inject if `actionName` is a bravado action for this character, else null
export function getGrantForAction(classOption: MaybeClass, actionName: string): GrantOnOutcome | null {
    const f = featureOf(classOption);
    if (!f?.grantOnOutcome) return null;
    return getBravadoActions(classOption).includes(actionName) ? f.grantOnOutcome : null;
}

export function getStrikeRider(classOption: MaybeClass): StrikeRider | null {
    return featureOf(classOption)?.strikeRider ?? null;
}

//Auto strike-riders: always-on conditional Strike damage with no confirm modal, gated by an actor
//or target condition (e.g. Rogue Sneak Attack vs off-guard, Thaumaturge vs exploited, Ranger
//precision edge vs hunted prey). Returns [] when the feature defines none.
export function getAutoRiders(classOption: MaybeClass): AutoRider[] {
    return featureOf(classOption)?.autoRiders ?? [];
}

//True if a weapon { group, traits:[{name}] } satisfies a single filter clause
function weaponMatchesClause(clause: WeaponClause, weapon: StrikeWeapon | null | undefined): boolean {
    const group = weapon?.group ?? "";
    const traitNames = (weapon?.traits ?? []).map(t => t.name);
    if (clause.melee && RANGED_GROUPS.has(group)) return false;
    if (clause.ranged && !RANGED_GROUPS.has(group)) return false;
    if (clause.group && group !== clause.group) return false;
    if (clause.traitsAny && !clause.traitsAny.some(t => traitNames.includes(t))) return false;
    return true;
}

//True if the weapon qualifies for the rider (any clause matches)
export function weaponMatchesFilter(
    rider: Pick<StrikeRider, "weaponFilter"> | null | undefined, weapon: StrikeWeapon | null | undefined,
): boolean {
    return (rider?.weaponFilter ?? []).some(clause => weaponMatchesClause(clause, weapon));
}

//Match a weapon against an augment filter: the string "allStrikes" (or a missing filter) matches any
//weapon; otherwise an array of clauses where any matching clause qualifies (same as weaponFilter).
export function weaponMatchesAugmentFilter(
    filter: WeaponFilter | undefined, weapon: StrikeWeapon | null | undefined,
): boolean {
    if (!filter || filter === "allStrikes") return true;
    return (Array.isArray(filter) ? filter : []).some(clause => weaponMatchesClause(clause, weapon));
}

//Resolve a chosen rider option to a concrete damage descriptor using the character's config, or null.
//Returns { kind:"flat", value } | { kind:"dice", numRolled, diceRolled } | null (for "normal").
export function resolveRiderDamage(
    classOption: MaybeClass, option: Pick<RiderOption, "damage"> | null | undefined,
): RiderDamage | null {
    if (!option?.damage) return null;
    const cfg = classOption?.config ?? {};
    if (option.damage.kind === "flat") {
        const value = Number(cfg[option.damage.from]);
        return Number.isFinite(value) && value > 0 ? { kind: "flat", value } : null;
    }
    const raw = cfg[option.damage.from];
    return isRollable(raw) ? { kind: "dice", numRolled: raw.numRolled, diceRolled: raw.diceRolled } : null;
}
