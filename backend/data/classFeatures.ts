import { isRollable } from "../utility/diceUtils.ts";
import { RANGED_GROUPS } from "./weaponGroups.ts";
import type { ActionModule } from "../types/action.ts";
import type {
    AutoRider, ClassFeature, ClassOption, ConfigField, GrantOnOutcome, RiderDamage, RiderOption, StrikeRider, WeaponClause,
    WeaponFilter,
} from "../types/classFeature.ts";

type MaybeClass = ClassOption | null | undefined;
type StrikeWeapon = Pick<ActionModule, "group" | "traits">;

export const CLASS_FEATURES: Record<string, ClassFeature> = {
    swashbuckler: {
        label: "Swashbuckler",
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
            weaponFilter: [
                { traitsAny: ["agile", "finesse"], melee: true },
                { group: "brawling", traitsAny: ["agile", "finesse"] },
            ],
            //The rider's own condition gates the damage; the one on each option decides whether there is a choice to prompt for
            options: [
                { id: "preciseStrike", label: "Precise Strike",          default: true, requiresCondition: "panache", damage: { from: "preciseStrike", kind: "flat" } },
                { id: "normal",        label: "Normal",                  damage: null },
                { id: "finisher",      label: "Precise Strike Finisher", requiresCondition: "panache", damage: { from: "finisherDice", kind: "dice" }, consumesCondition: "panache" },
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
    rogue: {
        label: "Rogue",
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
        configFields: [
            { key: "precisionDie", label: "Precision edge dice", type: "dmgDie", default: "1d8" },
        ],
        autoRiders: [
            {
                id: "precisionEdge",
                label: "Precision",
                requiresTargetCondition: "hunted-prey",
                weaponFilter: "allStrikes",
                //PF2e: "the first time you hit", so a missed opening Strike keeps the die for the next one
                oncePerTurnOnHit: true,
                damage: { from: "precisionDie", kind: "dice" },
                category: "precision",
            },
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
            //PF2e uses the type of the last spell cast, which is not recorded here, so the sheet names it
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
            //PF2e: a two-action Heal restores 1d8 + 8 for each spell rank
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
        //The stored key and option id keep the pre-remaster "powerAttack" name so saved characters still load
        configFields: [
            { key: "powerAttackDice", label: "Vicious Swing extra dice", type: "dmgDie", default: "1d8" },
        ],
        strikeRider: {
            weaponFilter: [{ melee: true }],
            options: [
                { id: "normal", label: "Normal", default: true, damage: null },
                //PF2e: Vicious Swing counts as two attacks for the multiple attack penalty
                { id: "powerAttack", label: "Vicious Swing (2 actions)", mapCost: 2, actionCost: 2, oncePerTurnTrait: "flourish", damage: { from: "powerAttackDice", kind: "dice" }, category: "untyped" },
            ],
        },
    },
    gunslinger: {
        label: "Gunslinger",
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
        grantsActions: ["Elemental Blast"],
        configFields: [
            { key: "blastDice", label: "Elemental Blast dice", type: "dmgDie", default: "1d8" },
            { key: "blastElement", label: "Blast element", type: "text", default: "fire" },
        ],
    },
    monk: {
        label: "Monk",
        //The stored key keeps the pre-remaster "kiStrike" name so saved characters still load
        grantsActions: ["Inner Upheaval"],
        focusPoints: 1,
        configFields: [
            { key: "kiStrikeDice", label: "Inner Upheaval dice (d6)", type: "number", default: 1 },
        ],
    },
    oracle:   { label: "Oracle",   focusPoints: 1 },
    psychic:  { label: "Psychic",  focusPoints: 1 },
    sorcerer: { label: "Sorcerer", focusPoints: 1 },
    summoner: { label: "Summoner", focusPoints: 1 },
    witch:    { label: "Witch",    focusPoints: 1 },
    wizard:   { label: "Wizard",   focusPoints: 1 },
};

export const featureFocusPoints = (featureId: string): number => CLASS_FEATURES[featureId]?.focusPoints ?? 0;

export const getFeatureConfigFields = (featureId: string): ConfigField[] => CLASS_FEATURES[featureId]?.configFields ?? [];

const featureOf = (classOption: MaybeClass) => (classOption?.feature ? CLASS_FEATURES[classOption.feature] : null);

export function getBravadoActions(classOption: MaybeClass): string[] {
    const f = featureOf(classOption);
    if (!f?.styles || !classOption?.style) return [];
    return [...new Set([...(f.bravadoActions ?? []), ...(f.styles[classOption.style]?.bravadoActions ?? [])])];
}

export function getFeatureActions(classOption: MaybeClass): string[] {
    const f = featureOf(classOption);
    if (!f) return [];
    return [...new Set([...(f.grantsActions ?? []), ...getBravadoActions(classOption)])];
}

export function actorHasFeatureAction(classOption: MaybeClass, actionName: string): boolean {
    return getFeatureActions(classOption).includes(actionName);
}

export function getGrantForAction(classOption: MaybeClass, actionName: string): GrantOnOutcome | null {
    const f = featureOf(classOption);
    if (!f?.grantOnOutcome) return null;
    return getBravadoActions(classOption).includes(actionName) ? f.grantOnOutcome : null;
}

export function getStrikeRider(classOption: MaybeClass): StrikeRider | null {
    return featureOf(classOption)?.strikeRider ?? null;
}

export function getAutoRiders(classOption: MaybeClass): AutoRider[] {
    return featureOf(classOption)?.autoRiders ?? [];
}

function weaponMatchesClause(clause: WeaponClause, weapon: StrikeWeapon | null | undefined): boolean {
    const group = weapon?.group ?? "";
    const traitNames = (weapon?.traits ?? []).map(t => t.name);
    if (clause.melee && RANGED_GROUPS.has(group)) return false;
    if (clause.ranged && !RANGED_GROUPS.has(group)) return false;
    if (clause.group && group !== clause.group) return false;
    if (clause.traitsAny && !clause.traitsAny.some(t => traitNames.includes(t))) return false;
    return true;
}

export function weaponMatchesFilter(
    rider: Pick<StrikeRider, "weaponFilter"> | null | undefined, weapon: StrikeWeapon | null | undefined,
): boolean {
    return (rider?.weaponFilter ?? []).some(clause => weaponMatchesClause(clause, weapon));
}

export function weaponMatchesAugmentFilter(
    filter: WeaponFilter | undefined, weapon: StrikeWeapon | null | undefined,
): boolean {
    if (!filter || filter === "allStrikes") return true;
    return (Array.isArray(filter) ? filter : []).some(clause => weaponMatchesClause(clause, weapon));
}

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
