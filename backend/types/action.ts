import type { Outcome } from "../data/outcomeDefs.ts";
import type { Dice, DicePool } from "../utility/diceUtils.ts";
import type { Duration } from "./condition.ts";
import type { StatName } from "./stats.ts";

export type EffectTarget = "targetCharacters" | "activeActor";

export type DamageCategory = "persistent" | "splash" | "precision" | "untyped" | "status";

export interface DamageModifier {
    kind: "immunity" | "resistance" | "weakness";
    value?: number;
    delta: number;
}

//What resolving an amount of dice leaves on the effect for the log and the statistics to read
interface RolledAmount {
    number: Dice;
    multiplier?: number | null;
    avgMultiplier?: number;
    resolvedValue?: number;
    exactValue?: number;
    _outcomeKey?: Outcome;
    _outcomeChance?: number;
    _avgMultiplier?: number;
    _diceRolls?: number[];
    _bonusRolls?: number[];
    _diceModifier?: number;
    _diceMultiplier?: number;
    _critSpec?: boolean;
    _classRider?: boolean;
    _critBonusDie?: boolean;
    _heightened?: boolean;
}

export interface DamageEffect extends RolledAmount {
    type: "damage";
    damageType?: string;
    category?: DamageCategory;
    recoveryDC?: number;
    target?: EffectTarget;
    _augment?: { source: string; label: string };
    _spends?: string;
    _rawDamage?: number;
    _rawDamageExact?: number;
    _damageModifiers?: DamageModifier[];
    _tempHPAbsorbed?: number;
}

export interface HealingEffect extends RolledAmount {
    type: "healing";
    target?: EffectTarget;
    _rawHealing?: number;
    _rawHealingExact?: number;
}

export interface ConditionEffect {
    type: "addCondition" | "removeCondition";
    condition: string;
    adjustBy?: number;
    duration?: Duration;
    target?: EffectTarget;
    damageType?: string;
    against?: "opponent";
    consumedByIncomingStrike?: boolean;
    endsOnObviousAction?: boolean;
    preRollAttack?: boolean;
    carry?: { preRolledAttack: number };
    exactValue?: number;
    _critSpec?: boolean;
}

export interface TempHPEffect {
    type: "tempHP";
    value: number;
    target?: EffectTarget;
}

export type AmountEffect = DamageEffect | HealingEffect;

export type ActionEffect = AmountEffect | ConditionEffect | TempHPEffect;

//A "$key" stands for a value on the character sheet, filled in by hydrateFeatureAction
type ConfigToken = `$${string}`;

type Tokenised<Effect, Field extends keyof Effect> =
    Omit<Effect, Field> & { [Key in Field]: Effect[Key] | ConfigToken };

export type EffectTemplate =
    | Tokenised<DamageEffect, "number" | "damageType">
    | Tokenised<HealingEffect, "number">
    | Tokenised<ConditionEffect, "adjustBy">
    | Tokenised<TempHPEffect, "value">;

export interface OutcomeResult<Effect = ActionEffect> {
    text?: string;
    effects?: Effect[];
}

export type Outcomes<Effect = ActionEffect> = Partial<Record<Outcome, OutcomeResult<Effect>>>;

export interface TraitData {
    damageType?: string;
    element?: string;
    diceRolled?: string;
    threshold?: number;
    die?: string;
    wielded?: string;
}

export interface Trait {
    name: string;
    label?: string;
    data?: TraitData;
}

//"toHit" is how weapons saved before strHit and dexHit were split still name their stat
export type CheckStat = StatName | "toHit" | "spellAttack" | "none";

export interface Check {
    actorStat: CheckStat;
    targetStat: CheckStat;
    reverseOutcome?: boolean;
}

export interface Heightening {
    interval?: number;
    dice?: DicePool;
    flat?: number;
}

export type Grip = "one" | "two";

export interface ActionModule<Effect = ActionEffect> {
    _id?: string;
    name: string;
    type: "roll" | "automatic";
    category?: "weapon" | "spell";
    targetType: "self" | "single" | "aoe";
    actionCost?: number | "reaction";
    description?: string;
    traits?: Trait[];
    check?: Check;
    basicSave?: boolean;
    effects?: Effect[];
    outcomes?: Outcomes<Effect>;
    group?: string;
    potency?: number;
    striking?: number;
    rank?: number;
    heightening?: Heightening | null;
}

export type ActionTemplate = ActionModule<EffectTemplate>;

//An action granted by a class, so whoever uses it has to be checked for that class
export interface FeatureAction extends ActionTemplate {
    _feature: true;
}

//An action with everything the attacker answered and their conditions changed about this one use of it
export interface PreparedAction extends ActionModule {
    movedBeforeStrike?: boolean;
    grip?: Grip;
    rangeIncrement?: number;
    mapCost?: number;
    attackStatOverride?: StatName;
    attackRollOverride?: number;
    consumesConditions?: string[];
    consumesTargetConditions?: { targetId: string; slug: string }[];
}
