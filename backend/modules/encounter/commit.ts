/*
    What a resolved action actually does to a character. The resolver hands back a candidate result;
    this is what decides which of it lands.

    In luck and avg mode the resolver has applied everything and only the turn-relative durations and
    the off-guard ledger are left. In choose mode nothing is applied yet, and this is where the
    condition hierarchy, the reapplication rules, the temp HP pool and the off-guard sourcing live.

    frontend/src/utils/applyPendingAction applies the same rules in the same order for live play.
    Here the off-guard list and the character write arrive as arguments, so nothing touches a store.
*/

import {
    isCoveredByHigher, supersededBy, isImmuneToCondition, conditionLevel, CONDITION_PASSTHROUGH,
} from "../resolveActionHelper/actionResolution.ts";
import { offGuardEffects } from "../effects/effectModules/effectModules.ts";
import { buildConditionSource, resolveConditionSource } from "../../utility/conditionSource.ts";
import { applyDamageToPools } from "../../utility/hpPools.ts";
import { OFF_GUARD } from "./turn.ts";
import type { ActionEffect, ConditionEffect } from "../../types/action.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { AppliedCondition, Duration, DurationType, NewId, Provenance, Side } from "../../types/condition.ts";

//Whose action it was and when, which every condition it leaves carries back
export interface ActionContext {
    actorId: string;
    actorName: string;
    actorSide?: Side;
    round: number;
    actionName?: string | null;
    newId?: NewId;
}

type MaybeContext = ActionContext | null | undefined;

//The conditions that make a creature off-guard, read off the effect modules rather than served
const OFF_GUARD_SOURCES = new Set(offGuardEffects);

const OFF_GUARD_DESCRIPTION =
    "You're distracted or otherwise unable to focus your full attention on defense. "
    + "You take a -2 circumstance penalty to AC.";

//Durations that run out on the applying creature's turn, so they need to know whose turn that is
const ACTOR_CLOCK_DURATIONS = new Set<DurationType>(["endOfNextTurn", "startOfNextTurn", "sustained"]);

export const provenanceFrom = (context: MaybeContext): Provenance => (context ? {
    actor: { id: context.actorId, name: context.actorName, side: context.actorSide },
    round: context.round ?? null,
    actionName: context.actionName ?? null,
    ...(context.newId ? { newId: context.newId } : {}),
} : {});

//Stamps round and actor onto the turn-relative durations the resolver cannot fill in for itself
export function hydrateDuration(duration: Duration | undefined, context: MaybeContext): Duration {
    if (!duration) return { type: "manual" };
    if (ACTOR_CLOCK_DURATIONS.has(duration.type) && !duration.actorId) {
        return context
            ? { type: duration.type, actorId: context.actorId, actorName: context.actorName, appliedRound: context.round }
            : duration;
    }
    if (duration.type === "startOfTargetTurn" && duration.appliedRound == null) {
        return context ? { type: "startOfTargetTurn", appliedRound: context.round } : duration;
    }
    return duration;
}

export const hydrateEffects = (effects: AppliedCondition[] | undefined, context: MaybeContext): AppliedCondition[] =>
    (effects ?? []).map(e => (e.duration ? { ...e, duration: hydrateDuration(e.duration, context) } : e));

/*
    Off-guard is granted by another condition, so it inherits that condition's applier rather than
    looking self-applied. It still gets its own instanceId: sharing the feeding condition's id would
    make the two count as one instance. A "manual" toggle has no feeding condition, so it carries the
    provenance it was given instead.
*/
export function manageOffGuard(
    target: Combatant, sourceCondition: string, action: "add" | "remove" = "add", provenance: Provenance = {},
): Combatant {
    const offGuardSources = target.offGuardSources ?? [];
    const effects = target.effects ?? [];

    if (action === "add") {
        const newSources = offGuardSources.includes(sourceCondition)
            ? offGuardSources
            : [...offGuardSources, sourceCondition];
        const feeding = effects.find(e => e.slug === sourceCondition)?.source ?? null;
        const source = buildConditionSource(OFF_GUARD, feeding
            ? { actor: feeding.appliedBy, round: feeding.appliedRound, actionName: feeding.appliedByAction, origin: feeding.origin }
            : provenance);
        const newEffects = effects.some(e => e.slug === OFF_GUARD)
            ? effects
            : [...effects, {
                slug: OFF_GUARD, value: 1,
                description: OFF_GUARD_DESCRIPTION,
                source: feeding ? { ...source, viaCondition: sourceCondition } : source,
            }];
        return { ...target, offGuardSources: newSources, effects: newEffects };
    }

    if (action === "remove") {
        const newSources = offGuardSources.filter(src => src !== sourceCondition);
        return {
            ...target,
            offGuardSources: newSources,
            effects: newSources.length === 0 ? effects.filter(e => e.slug !== OFF_GUARD) : effects,
        };
    }

    return target;
}

/*
    The luck and avg path. The resolver already moved the hit points and applied the conditions, so
    what is left is the two things it could not know: which turn a turn-relative duration hangs on, and
    whether the conditions it added or removed have changed who is off-guard.
*/
export function commitResolved(before: Combatant, resolved: Combatant, context: MaybeContext): Combatant {
    //The resolver returns stats with every condition's penalty applied, so only its hit points are kept
    const { currentHealth, tempHP } = resolved.stats ?? {};
    const stats = {
        ...before.stats,
        ...(currentHealth !== undefined && { currentHealth }),
        ...(tempHP !== undefined && { tempHP }),
    };
    let merged = { ...before, ...resolved, stats, effects: hydrateEffects(resolved.effects, context) };

    const had = new Set((before.effects ?? []).map(e => e.slug));
    const has = new Set(merged.effects.map(e => e.slug));
    for (const slug of OFF_GUARD_SOURCES) {
        if (!had.has(slug) && has.has(slug)) merged = manageOffGuard(merged, slug, "add");
        if (had.has(slug) && !has.has(slug)) merged = manageOffGuard(merged, slug, "remove");
    }
    return merged;
}

//What a one-sided condition is aimed at, and anything the action pinned to it
function conditionExtras(effect: ConditionEffect, opponentId: string | null) {
    const extras: Partial<AppliedCondition> = {};
    if (effect.against === "opponent" && opponentId) extras.against = [opponentId];
    for (const key of CONDITION_PASSTHROUGH) if (effect[key] != null) extras[key] = effect[key];
    return extras;
}

/*
    The choose path. Nothing has been applied yet, so every rule about
    what a condition does when it meets one already there is enforced here.
*/
export function applyEffectsToChar(
    char: Combatant, effects: ActionEffect[] | undefined, context: MaybeContext,
    { ignoreHP = false, opponentId = null }: { ignoreHP?: boolean; opponentId?: string | null } = {},
): Combatant {
    const provenance = provenanceFrom(context);
    let updated: Combatant = { ...char, stats: { ...char.stats }, effects: [...(char.effects ?? [])] };

    for (const effect of effects ?? []) {
        if (effect.type === "damage") {
            if (ignoreHP) continue;
            //Persistent damage has no immediate HP loss; the condition it creates handles it
            if (effect.category === "persistent" || effect.resolvedValue === 0) continue;
            if (effect.resolvedValue === undefined) continue;
            //Temp HP absorbs before real HP
            updated = { ...updated, stats: { ...updated.stats, ...applyDamageToPools(updated.stats, effect.resolvedValue) } };

        } else if (effect.type === "healing") {
            if (ignoreHP || effect.resolvedValue === undefined) continue;
            //Fall back to currentHealth rather than Infinity, so HP cannot become unbounded
            const maxHealth = updated.stats.maxHealth ?? updated.stats.currentHealth ?? 0;
            updated = { ...updated, stats: { ...updated.stats, currentHealth: Math.min(maxHealth, updated.stats.currentHealth + effect.resolvedValue) } };

        } else if (effect.type === "tempHP") {
            //Temp HP (e.g. Rage) does not stack: keep the higher pool
            updated = { ...updated, stats: { ...updated.stats, tempHP: Math.max(updated.stats.tempHP ?? 0, Math.max(0, effect.value ?? 0)) } };

        } else if (effect.type === "addCondition") {
            const condName = effect.condition.toLowerCase();

            //Persistent damage conditions: immunity blocks it, and the type is stored for the tick
            if (condName.startsWith("persistent ") && effect.damageType) {
                const type = effect.damageType.toLowerCase();
                if ((updated.immunities ?? []).some(i => i.toLowerCase() === type)) continue;
                const duration = hydrateDuration(effect.duration, context);
                const existing = updated.effects.find(e => e.slug === condName);
                if (existing) {
                    //PF2e: the same damage type does not stack, so the higher amount stands
                    const newValue = Math.max(existing.value, effect.adjustBy ?? 1);
                    if (newValue > existing.value) {
                        const source = resolveConditionSource(existing, effect.adjustBy ?? 1, condName, provenance);
                        updated.effects = updated.effects.map(e => (e.slug === condName ? { ...e, value: newValue, duration, source } : e));
                    }
                } else {
                    updated.effects = [...updated.effects, {
                        slug: condName, value: effect.adjustBy || 1, damageType: type, duration,
                        source: buildConditionSource(condName, provenance),
                        ...conditionExtras(effect, opponentId),
                    }];
                }
                continue;
            }

            if (isImmuneToCondition(updated, condName)) continue;
            //Skip if a more severe condition already makes this one redundant
            if (isCoveredByHigher(condName, updated.effects)) continue;
            const level = conditionLevel(condName, effect.adjustBy || 1);
            const duration = hydrateDuration(effect.duration, context);
            const existing = updated.effects.find(e => e.slug === condName);
            if (existing) {
                //Apply the highest level; a reapplication always refreshes the duration
                const newValue = Math.max(existing.value, level);
                const source = resolveConditionSource(existing, level, condName, provenance);
                updated.effects = updated.effects.map(e => (e.slug === condName ? { ...e, value: newValue, duration, source } : e));
            } else {
                //Remove the less severe conditions this one supersedes
                const toRemove = new Set(supersededBy(condName));
                if (toRemove.size) updated.effects = updated.effects.filter(e => !toRemove.has(e.slug));
                updated.effects = [...updated.effects, {
                    slug: condName, value: level, duration,
                    source: buildConditionSource(condName, provenance),
                    ...conditionExtras(effect, opponentId),
                }];
                if (OFF_GUARD_SOURCES.has(condName)) updated = manageOffGuard(updated, condName, "add");
            }

        } else if (effect.type === "removeCondition") {
            const condName = effect.condition.toLowerCase();
            updated.effects = updated.effects.filter(e => e.slug !== condName);
            if (OFF_GUARD_SOURCES.has(condName)) updated = manageOffGuard(updated, condName, "remove");
        }
    }

    return updated;
}
