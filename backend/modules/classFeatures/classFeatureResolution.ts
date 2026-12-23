import { getGrantForAction, getStrikeRider, getAutoRiders, weaponMatchesFilter, weaponMatchesAugmentFilter, resolveRiderDamage } from "../../data/classFeatures.ts";
import { effectModules } from "../effects/effectModules/effectModules.ts";
import { isRollable, parseDiceString, type Dice } from "../../utility/diceUtils.ts";
import { mapOutcomes } from "../../utility/mapOutcomes.ts";
import { DAMAGE_TYPES } from "../../data/damageTypes.ts";
import type { Outcome } from "../../data/outcomeDefs.ts";
import type {
    ActionEffect, ActionModule, ActionTemplate, ConditionEffect, DamageCategory, DamageEffect, EffectTemplate, Outcomes,
    PreparedAction,
} from "../../types/action.ts";
import type { ClassOption, RiderDamage, WeaponFilter } from "../../types/classFeature.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { StrikeDamage } from "../../types/effect.ts";

//Bonus damage on a Strike, and what to credit it to
interface Augment {
    category?: DamageCategory;
    damageType?: string;
    source: string;
    label: string;
    spends?: string;
}

const MAX_RIDER_FLAT = 50;
const MAX_RIDER_DICE_NUM = 20;
const MAX_RIDER_DICE_FACES = 100;

//Clone an outcomes object with `effect` appended to each listed outcome's effects array
function pushIntoOutcomes(outcomes: Outcomes, outcomeKeys: Outcome[], effect: ActionEffect): Outcomes {
    const next = { ...outcomes };
    for (const key of outcomeKeys) {
        const o = next[key] ?? { effects: [] };
        next[key] = { ...o, effects: [...(o.effects ?? []), effect] };
    }
    return next;
}

//Convert a resolved damage descriptor into the clamped { numRolled, diceRolled, modifier } the dice
//utilities expect. Flat -> a pure modifier; dice -> N dN with no modifier. Shared by every rider path.
function augmentNumber(dmg: RiderDamage | null): Dice | null {
    if (!dmg) return null;
    return dmg.kind === "flat"
        ? { numRolled: 0, diceRolled: 1, modifier: Math.max(0, Math.min(MAX_RIDER_FLAT, dmg.value)) }
        : {
            numRolled: Math.max(1, Math.min(MAX_RIDER_DICE_NUM, dmg.numRolled)),
            diceRolled: Math.max(1, Math.min(MAX_RIDER_DICE_FACES, dmg.diceRolled)),
            modifier: 0,
        };
}

//Append a strike-augment damage effect to success (1*) and criticalSuccess (2*), mirroring how the
//weapon's own damage doubles on a crit. `_classRider` keeps formatAction from adding STR/striking to
//it; `_augment` carries { source, label } so the statistics can attribute the bonus damage.
function pushAugment(
    outcomes: Outcomes = {}, number: Dice, { category, damageType, source, label, spends }: Augment,
): Outcomes {
    const base: Omit<DamageEffect, "number"> = {
        type: "damage", category: category ?? "untyped", damageType, _classRider: true,
        _augment: { source, label }, ...(spends ? { _spends: spends } : {}),
    };
    return {
        ...outcomes,
        success: { ...outcomes.success, effects: [...(outcomes.success?.effects ?? []), { ...base, number }] },
        criticalSuccess: { ...outcomes.criticalSuccess, effects: [...(outcomes.criticalSuccess?.effects ?? []), { ...base, number, multiplier: 2 }] },
    };
}

/*
    Resolve "$configKey" tokens in a feature action's effect fields from the actor's classOption.config,
    so a static action template (e.g. Rage) can pull per-character values (rage damage, temp HP).

    A token standing where a dice object belongs is read as a dice string ("2d8"), because that is what
    a dmgDie config field holds; a token holding a word keeps the word, for fields like an element. The
    `number` slot is the only nesting that resolves, so `duration` is left alone as before.
*/
export function hydrateFeatureAction(module: ActionTemplate, classOption: ClassOption | null | undefined): ActionModule {
    const cfg = classOption?.config ?? {};
    const resolve = (v: unknown) => {
        if (typeof v !== "string" || !v.startsWith("$")) return v;
        const raw = cfg[v.slice(1)];
        //A word (an element, a damage type) is worth more than the 0 a number cast would give it
        if (typeof raw === "string" && raw.trim() !== "" && !Number.isFinite(Number(raw))) return raw;
        return Number(raw) || 0;
    };
    //A dice slot takes "2d8" from the config, or a bare number as a flat amount with no dice
    const resolveNumber = (v: unknown) => {
        if (typeof v !== "string" || !v.startsWith("$")) return v;
        const raw = cfg[v.slice(1)];
        if (isRollable(raw)) return { modifier: 0, ...raw };
        return parseDiceString(raw) ?? { numRolled: 0, diceRolled: 1, modifier: Number(raw) || 0 };
    };
    const hydrateEffects = (effects: EffectTemplate[] | undefined) => (effects ?? []).map(e => Object.fromEntries(
        Object.entries(e).map(([k, v]) => [k, k === "number" ? resolveNumber(v) : resolve(v)])
    ) as unknown as ActionEffect);
    const { effects, outcomes, ...rest } = module;
    if (effects) return { ...rest, effects: hydrateEffects(effects) };
    return outcomes
        ? { ...rest, outcomes: mapOutcomes(outcomes, o => ({ ...o, effects: hydrateEffects(o?.effects) })) }
        : rest;
}

//Grant pipeline: if `actionName` is a bravado action for this actor's class option, inject an
//actor-targeted addCondition into the configured outcomes (e.g. success/criticalSuccess -> panache).
//The engine only applies the resolved outcome's effects, so this respects luck/avg/choose modes.
//Returns the original module unchanged when no grant applies.
export function injectGrants<Action extends ActionModule>(actionModule: Action, actionName: string, activeActor: Combatant): Action {
    const grant = getGrantForAction(activeActor?.classOption, actionName);
    if (!grant || !actionModule?.outcomes) return actionModule;
    const effect: ConditionEffect = {
        type: "addCondition",
        condition: grant.condition,
        target: grant.target ?? "activeActor",
        duration: grant.duration ?? { type: "manual" },
    };
    return { ...actionModule, outcomes: pushIntoOutcomes(actionModule.outcomes, grant.outcomes, effect) };
}

/*
    Once-per-turn riders are spent by the Strike that lands, not by where it sits in the turn: the
    actor carries the ids already spent, cleared with mapAttacks at the start of a turn. Effects
    tagged `_spends` name the rider a landed Strike consumes, read back by spendsFromEffects.
*/
const riderAlreadySpent = (activeActor: Combatant, id: string) => (activeActor?.spentRiders ?? []).includes(id);

//The once-per-turn rider ids a landed Strike spends. Only Strike augments carry the tag, so the
//caller never has to worry about a save's reversed outcome keys.
export function spendsFromEffects(effects: ActionEffect[] | undefined): string[] {
    return [...new Set((effects ?? []).flatMap(e => ("_spends" in e && e._spends ? [e._spends] : [])))];
}

//Strike-rider pipeline: validate the chosen option against the registry, the weapon filter, and the
//actor's required condition, then inject a precision damage instance into success (1x) and
//criticalSuccess (2x) - mirroring how the weapon's own damage doubles on a crit.
export function injectStrikeRider(
    dbAction: PreparedAction, activeActor: Combatant, choice: { optionId?: string } | null,
): PreparedAction {
    if (!choice?.optionId || dbAction?.category !== "weapon") return dbAction;
    const rider = getStrikeRider(activeActor?.classOption);
    if (!rider) return dbAction;
    const option = rider.options.find(o => o.id === choice.optionId);
    if (!option?.damage) return dbAction; //"normal" or unknown -> no rider
    //A rider with no required condition is always open, e.g. choosing to Power Attack
    const hasCondition = !rider.requiresCondition || (activeActor.effects ?? []).some(e => e.slug === rider.requiresCondition);
    if (!hasCondition || !weaponMatchesFilter(rider, dbAction)) return dbAction;
    //A two-action Strike can only be the opening one, so later swings never get the rider
    if (rider.onlyFirstAttack && (activeActor.mapAttacks ?? 0) > 0) return dbAction;

    const dmg = resolveRiderDamage(activeActor.classOption, option);
    const number = augmentNumber(dmg);
    if (!number) return dbAction;
    const damageType = dbAction.outcomes?.success?.effects?.find(e => e.type === "damage")?.damageType ?? "untyped";
    //mapCost rides on the action so formatAction can charge more than one attack for this swing
    const mapCost = option.mapCost ?? rider.mapCost;
    return { ...dbAction, ...(mapCost ? { mapCost } : {}), outcomes: pushAugment(dbAction.outcomes, number, {
        category: option.category ?? rider.category ?? "precision",
        damageType, source: rider.requiresCondition ?? option.id, label: option.label,
    }) };
}

/*
    A condition whose damage type is named on the character sheet rather than fixed by the module:
    Arcane Cascade follows the damage type of the magus's most recent spell, which nothing tracks, so
    the sheet names it. Config is free-form, so an unrecognised word falls back to the module's own.
*/
const KNOWN_DAMAGE_TYPES = new Set(DAMAGE_TYPES.map(t => t.toLowerCase()));
function configuredDamageType(activeActor: Combatant, sd: StrikeDamage): string | null {
    if (!sd.damageTypeFromConfig) return null;
    const chosen = activeActor?.classOption?.config?.[sd.damageTypeFromConfig];
    if (typeof chosen !== "string") return null;
    return KNOWN_DAMAGE_TYPES.has(chosen.trim().toLowerCase()) ? chosen.trim() : null;
}

//Collect always-on Strike augments from the actor's conditions (effect modules with `strikeDamage`,
//e.g. Rage, Inspire Courage) - gated by the weapon filter and (optionally) "first attack of the turn".
function conditionStrikeAugments(activeActor: Combatant, dbAction: PreparedAction) {
    const out: (Augment & { dmg: RiderDamage })[] = [];
    const firstAttack = (activeActor?.mapAttacks ?? 0) === 0;
    for (const eff of activeActor?.effects ?? []) {
        const sd = effectModules[eff.slug?.toLowerCase()]?.strikeDamage;
        if (!sd) continue;
        if (!weaponMatchesAugmentFilter(sd.filter, dbAction)) continue;
        if (sd.onlyFirstAttack && !firstAttack) continue;
        //Amount: read the condition's stored value (set by the granting action) or a fixed value.
        //kind "dice" treats the amount as a number of dice (e.g. devised: value d6); else flat.
        const stored = sd.fromValue ? (eff.value ?? 0) : (sd.value ?? 0);
        //Rage: "halved if your weapon or unarmed attack is agile", rounded down like every PF2e halving
        const agile = (dbAction?.traits ?? []).some(t => t.name === "agile");
        const amount = (sd.halveWhenAgile && agile) ? Math.floor(stored / 2) : stored;
        if (!(amount > 0)) continue;
        const dmg: RiderDamage = sd.kind === "dice"
            ? { kind: "dice", numRolled: amount, diceRolled: sd.diceFaces ?? 6 }
            : { kind: "flat", value: amount };
        const damageType = configuredDamageType(activeActor, sd) ?? sd.damageType;
        out.push({ dmg, category: sd.category, damageType, source: eff.slug, label: sd.label ?? eff.slug });
    }
    return out;
}

//Collect always-on Strike augments from the feature's autoRiders, gated by an actor or target
//condition (target-gated riders only apply to single-target Strikes - check the sole target).
function autoRiderAugments(activeActor: Combatant, targetCharacters: Combatant[], dbAction: PreparedAction) {
    const out: (Augment & { dmg: RiderDamage })[] = [];
    const firstAttack = (activeActor?.mapAttacks ?? 0) === 0;
    for (const rider of getAutoRiders(activeActor?.classOption)) {
        if (!weaponMatchesAugmentFilter(rider.weaponFilter, dbAction)) continue;
        if (rider.onlyFirstAttack && !firstAttack) continue;
        if (rider.oncePerTurnOnHit && riderAlreadySpent(activeActor, rider.id)) continue;
        if (rider.requiresCondition && !(activeActor?.effects ?? []).some(e => e.slug === rider.requiresCondition)) continue;
        if (rider.requiresTargetCondition) {
            const soleTarget = targetCharacters?.length === 1 ? targetCharacters[0] : null;
            if (!(soleTarget?.effects ?? []).some(e => e.slug === rider.requiresTargetCondition)) continue;
        }
        const dmg = resolveRiderDamage(activeActor.classOption, rider);
        if (!dmg) continue;
        out.push({
            dmg, category: rider.category ?? "precision", damageType: rider.damageType,
            source: rider.requiresTargetCondition ?? rider.requiresCondition ?? rider.id,
            label: rider.label ?? rider.id, ...(rider.oncePerTurnOnHit && { spends: rider.id }),
        });
    }
    return out;
}

/*
    What a condition changes about the attack roll itself, rather than about the damage: Devise a
    Stratagem lets the Strike roll Intelligence in place of Strength or Dexterity, and use the d20
    rolled when the stratagem was devised. Gated by the same weapon filter as the condition's dice.
*/
function attackRollOverrides(activeActor: Combatant, dbAction: PreparedAction) {
    const out: Pick<PreparedAction, "attackStatOverride" | "attackRollOverride"> = {};
    for (const eff of activeActor?.effects ?? []) {
        const sd = effectModules[eff.slug?.toLowerCase()]?.strikeDamage;
        if (!sd) continue;
        if (!sd.substituteAttackStat && !sd.usesPreRolledAttack) continue;
        if (!weaponMatchesAugmentFilter(sd.filter, dbAction)) continue;
        if (sd.substituteAttackStat) out.attackStatOverride = sd.substituteAttackStat;
        if (sd.usesPreRolledAttack && eff.preRolledAttack) out.attackRollOverride = eff.preRolledAttack;
    }
    return out;
}

/*
    Conditions that buy exactly one Strike (Inner Upheaval) and are gone once it is made, hit or
    miss. Both halves of such a condition leave together, which is the point: an attack bonus that
    outlived its dice would ride every remaining swing of the turn.
*/
function conditionsConsumedByStrike(activeActor: Combatant, dbAction: PreparedAction): string[] {
    return (activeActor?.effects ?? [])
        .filter(eff => {
            const mod = effectModules[eff.slug?.toLowerCase()];
            return mod?.consumedByStrike && weaponMatchesAugmentFilter(mod.strikeDamage?.filter, dbAction);
        })
        .map(eff => eff.slug);
}

/*
    Conditions on the target that this Strike spends: a Feint buys off-guard against one melee
    attack, and making that attack ends it whether or not it lands. Only the creature the condition
    was aimed at spends it.
*/
const MELEE_ONLY: WeaponFilter = [{ melee: true }];
function targetConditionsConsumedByStrike(activeActor: Combatant, targetCharacters: Combatant[], dbAction: PreparedAction) {
    if (!weaponMatchesAugmentFilter(MELEE_ONLY, dbAction)) return [];
    const out: { targetId: string; slug: string }[] = [];
    for (const char of targetCharacters ?? []) {
        for (const eff of char.effects ?? []) {
            if (!eff.consumedByIncomingStrike) continue;
            if (eff.against && !eff.against.includes(activeActor?.id)) continue;
            out.push({ targetId: char.id, slug: eff.slug });
        }
    }
    return out;
}

//Strike-augment pipeline: append always-on bonus damage from the actor's conditions and the feature's
//autoRiders to a weapon Strike, plus anything those conditions change about the attack roll. Runs
//after injectStrikeRider so a chosen rider and passive augments stack. No-op for non-weapon actions.
export function injectStrikeAugments(
    dbAction: PreparedAction, activeActor: Combatant, targetCharacters: Combatant[],
): PreparedAction {
    if (dbAction?.category !== "weapon") return dbAction;
    const consumed = conditionsConsumedByStrike(activeActor, dbAction);
    const consumedOnTargets = targetConditionsConsumedByStrike(activeActor, targetCharacters, dbAction);
    const overrides = {
        ...attackRollOverrides(activeActor, dbAction),
        ...(consumed.length > 0 && { consumesConditions: consumed }),
        ...(consumedOnTargets.length > 0 && { consumesTargetConditions: consumedOnTargets }),
    };
    const augments = [
        ...conditionStrikeAugments(activeActor, dbAction),
        ...autoRiderAugments(activeActor, targetCharacters, dbAction),
    ];
    if (augments.length === 0) {
        return Object.keys(overrides).length > 0 ? { ...dbAction, ...overrides } : dbAction;
    }
    const physicalType = dbAction.outcomes?.success?.effects?.find(e => e.type === "damage")?.damageType ?? "untyped";
    let outcomes: Outcomes = { ...dbAction.outcomes };
    for (const aug of augments) {
        const number = augmentNumber(aug.dmg);
        if (!number) continue;
        const damageType = (!aug.damageType || aug.damageType === "same") ? physicalType : aug.damageType;
        outcomes = pushAugment(outcomes, number, { category: aug.category, damageType, source: aug.source, label: aug.label, spends: aug.spends });
    }
    return { ...dbAction, ...overrides, outcomes };
}
