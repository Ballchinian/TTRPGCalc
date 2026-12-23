import type { DamageCategory } from "./action.ts";
import type { WeaponFilter } from "./classFeature.ts";
import type { Duration } from "./condition.ts";
import type { StatName } from "./stats.ts";

//Shorthand for several stats at once, spelled out in modules/effects/statExpansions.ts
export type StatGroup =
    | "checks" | "skills" | "saves" | "dcs" | "strChecks" | "strDamage" | "conChecks" | "dexChecks" | "intChecks"
    | "wisChecks" | "chaChecks";

export interface StatModifier {
    bonusType: "status" | "circumstance" | "item";
    affectedStats: (StatName | StatGroup)[];
    operation: "add" | "subtract";
    //Used in place of the condition's value
    fixedValue?: number;
    minValueForStat?: Partial<Record<StatName | StatGroup, number>>;
}

export interface StrikeDamage {
    kind: "flat" | "dice";
    label: string;
    //The condition's own value is the amount, rather than `value`
    fromValue?: boolean;
    value?: number;
    diceFaces?: number;
    category: DamageCategory;
    //"same" is the weapon's own type
    damageType: string;
    damageTypeFromConfig?: string;
    filter?: WeaponFilter;
    halveWhenAgile?: boolean;
    onlyFirstAttack?: boolean;
    substituteAttackStat?: StatName;
    usesPreRolledAttack?: boolean;
}

export interface TraitFlatCheck {
    trait: string;
    dc: number;
    perValue?: number;
}

export interface EffectModule {
    name: string;
    maxLevel: number | "infinite";
    category?: "effect" | "stance";
    defaultDuration: Duration;
    description: string;
    offGuard?: boolean;
    cannotAttack?: boolean;
    persistent?: boolean;
    extraActions?: number;
    consumedByStrike?: boolean;
    statModifier?: StatModifier;
    statModifiers?: StatModifier[];
    strikeDamage?: StrikeDamage;
    traitFlatCheck?: TraitFlatCheck;
    targetFlatCheck?: { dc: number };
}
