import type { DamageCategory } from "./action.ts";
import type { WeaponFilter } from "./classFeature.ts";
import type { Duration } from "./condition.ts";
import type { StatName } from "./stats.ts";

export type StatGroup =
    | "checks" | "attacks" | "skills" | "saves" | "dcs" | "strChecks" | "strDamage" | "conChecks" | "dexChecks"
    | "intChecks" | "wisChecks" | "chaChecks";

export type AffectedStat = StatName | "spellAttack";

export interface StatModifier {
    bonusType: "status" | "circumstance" | "item";
    affectedStats: (StatName | StatGroup)[];
    operation: "add" | "subtract";
    fixedValue?: number;
    minValueForStat?: Partial<Record<AffectedStat | StatGroup, number>>;
}

export interface StrikeDamage {
    kind: "flat" | "dice";
    label: string;
    fromValue?: boolean;
    value?: number;
    diceFaces?: number;
    category: DamageCategory;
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
    resistsSpells?: boolean;
    traitFlatCheck?: TraitFlatCheck;
    targetFlatCheck?: { dc: number };
}
