import type { DamageCategory } from "./action.ts";
import type { Duration } from "./condition.ts";
import type { Outcome } from "../data/outcomeDefs.ts";
import type { WeaponGroup } from "../data/weaponGroups.ts";

//The class a character was given, with the numbers and words its features need
export interface ClassOption {
    feature?: string;
    style?: string;
    config?: Record<string, unknown>;
}

export interface WeaponClause {
    melee?: boolean;
    ranged?: boolean;
    group?: WeaponGroup;
    traitsAny?: string[];
}

export type WeaponFilter = "allStrikes" | WeaponClause[];

export type RiderDamage =
    | { kind: "flat"; value: number }
    | { kind: "dice"; numRolled: number; diceRolled: number };

//Which config field holds the amount, and how to read it
interface RiderDamageField {
    from: string;
    kind: RiderDamage["kind"];
}

export interface RiderOption {
    id: string;
    label: string;
    default?: boolean;
    requiresCondition?: string;
    consumesCondition?: string;
    damage: RiderDamageField | null;
    category?: DamageCategory;
    mapCost?: number;
    actionCost?: number;
    oncePerTurnTrait?: string;
    spentReason?: string;
}

export interface StrikeRider {
    requiresCondition?: string;
    weaponFilter: WeaponClause[];
    options: RiderOption[];
    onlyFirstAttack?: boolean;
    mapCost?: number;
    category?: DamageCategory;
}

export interface AutoRider {
    id: string;
    label: string;
    requiresCondition?: string;
    requiresTargetCondition?: string;
    weaponFilter: WeaponFilter;
    onlyFirstAttack?: boolean;
    oncePerTurnOnHit?: boolean;
    damage: RiderDamageField;
    category?: DamageCategory;
    damageType?: string;
}

export interface GrantOnOutcome {
    outcomes: Outcome[];
    condition: string;
    target?: "activeActor";
    duration?: Duration;
}

export interface ConfigField {
    key: string;
    label: string;
    type: "number" | "dmgDie" | "select" | "text";
    optionsFrom?: "damageTypes";
    default: string | number;
}

export interface ClassFeature {
    label: string;
    styles?: Record<string, { label: string; bravadoActions: string[] }>;
    bravadoActions?: string[];
    grantsActions?: string[];
    focusPoints?: number;
    configFields?: ConfigField[];
    grantOnOutcome?: GrantOnOutcome;
    strikeRider?: StrikeRider;
    autoRiders?: AutoRider[];
}
