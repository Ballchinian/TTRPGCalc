import { getGrantForAction, getStrikeRider, getAutoRiders, weaponMatchesFilter, weaponMatchesAugmentFilter, resolveRiderDamage } from "../../data/classFeatures.ts";
import { effectModules } from "../effects/effectModules/effectModules.ts";
import { withUnseenOffGuard } from "../resolveActionHelper/unseenOffGuard.ts";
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

function pushIntoOutcomes(outcomes: Outcomes, outcomeKeys: Outcome[], effect: ActionEffect): Outcomes {
    const next = { ...outcomes };
    for (const key of outcomeKeys) {
        const o = next[key] ?? { effects: [] };
        next[key] = { ...o, effects: [...(o.effects ?? []), effect] };
    }
    return next;
}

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

//`_classRider` keeps Strength and striking dice off the effect, so a rider only doubles on a critical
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

export function hydrateFeatureAction(module: ActionTemplate, classOption: ClassOption | null | undefined): ActionModule {
    const cfg = classOption?.config ?? {};
    const resolve = (v: unknown) => {
        if (typeof v !== "string" || !v.startsWith("$")) return v;
        const raw = cfg[v.slice(1)];
        //A word such as an element would turn into 0 as a number
        if (typeof raw === "string" && raw.trim() !== "" && !Number.isFinite(Number(raw))) return raw;
        return Number(raw) || 0;
    };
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

const riderAlreadySpent = (activeActor: Combatant, id: string) => (activeActor?.spentRiders ?? []).includes(id);

export function spendsFromEffects(effects: ActionEffect[] | undefined): string[] {
    return [...new Set((effects ?? []).flatMap(e => ("_spends" in e && e._spends ? [e._spends] : [])))];
}

export function injectStrikeRider(
    dbAction: PreparedAction, activeActor: Combatant, choice: { optionId?: string } | null,
): PreparedAction {
    if (!choice?.optionId || dbAction?.category !== "weapon") return dbAction;
    const rider = getStrikeRider(activeActor?.classOption);
    if (!rider) return dbAction;
    const option = rider.options.find(o => o.id === choice.optionId);
    if (!option?.damage) return dbAction;
    const hasCondition = !rider.requiresCondition || (activeActor.effects ?? []).some(e => e.slug === rider.requiresCondition);
    if (!hasCondition || !weaponMatchesFilter(rider, dbAction)) return dbAction;
    //A two-action Strike can only be the opening one
    if (rider.onlyFirstAttack && (activeActor.mapAttacks ?? 0) > 0) return dbAction;

    const dmg = resolveRiderDamage(activeActor.classOption, option);
    const number = augmentNumber(dmg);
    if (!number) return dbAction;
    const damageType = dbAction.outcomes?.success?.effects?.find(e => e.type === "damage")?.damageType ?? "untyped";
    const mapCost = option.mapCost ?? rider.mapCost;
    return { ...dbAction, ...(mapCost ? { mapCost } : {}), outcomes: pushAugment(dbAction.outcomes, number, {
        category: option.category ?? rider.category ?? "precision",
        damageType, source: rider.requiresCondition ?? option.id, label: option.label,
    }) };
}

//Arcane Cascade follows the magus's last spell, which nothing tracks, so the sheet names the damage type
const KNOWN_DAMAGE_TYPES = new Set(DAMAGE_TYPES.map(t => t.toLowerCase()));
function configuredDamageType(activeActor: Combatant, sd: StrikeDamage): string | null {
    if (!sd.damageTypeFromConfig) return null;
    const chosen = activeActor?.classOption?.config?.[sd.damageTypeFromConfig];
    if (typeof chosen !== "string") return null;
    return KNOWN_DAMAGE_TYPES.has(chosen.trim().toLowerCase()) ? chosen.trim() : null;
}

function conditionStrikeAugments(activeActor: Combatant, dbAction: PreparedAction) {
    const out: (Augment & { dmg: RiderDamage })[] = [];
    const firstAttack = (activeActor?.mapAttacks ?? 0) === 0;
    for (const eff of activeActor?.effects ?? []) {
        const sd = effectModules[eff.slug?.toLowerCase()]?.strikeDamage;
        if (!sd) continue;
        if (!weaponMatchesAugmentFilter(sd.filter, dbAction)) continue;
        if (sd.onlyFirstAttack && !firstAttack) continue;
        const stored = sd.fromValue ? (eff.value ?? 0) : (sd.value ?? 0);
        //PF2e: Rage adds half its damage with an agile weapon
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

//A one-sided condition, such as a Feint's off-guard, counts only for the creature it is against
const carriesAgainst = (target: Combatant, actor: Combatant, slug: string) =>
    (withUnseenOffGuard(target, actor, null).effects ?? []).some(e => e.slug === slug && (!e.against || e.against.includes(actor.id)));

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
            if (!soleTarget || !carriesAgainst(soleTarget, activeActor, rider.requiresTargetCondition)) continue;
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

function conditionsConsumedByStrike(activeActor: Combatant, dbAction: PreparedAction): string[] {
    return (activeActor?.effects ?? [])
        .filter(eff => {
            const mod = effectModules[eff.slug?.toLowerCase()];
            return mod?.consumedByStrike && weaponMatchesAugmentFilter(mod.strikeDamage?.filter, dbAction);
        })
        .map(eff => eff.slug);
}

//PF2e: a Feint's off-guard lasts for one melee attack, whether or not it lands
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
