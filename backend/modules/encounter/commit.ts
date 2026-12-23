import {
    ACTOR_CLOCK_DURATIONS, conditionExtras, conditionLevel, isCoveredByHigher, isImmuneToCondition, supersededBy,
} from "../resolveActionHelper/actionResolution.ts";
import { isImmuneTo } from "../resolveActionHelper/damageModifiers.ts";
import { offGuardEffects } from "../effects/effectModules/effectModules.ts";
import { buildConditionSource, resolveConditionSource } from "../../utility/conditionSource.ts";
import { applyDamageToPools, grantTempHP } from "../../utility/hpPools.ts";
import { OFF_GUARD } from "./turn.ts";
import type { ActionEffect, AmountEffect, ConditionEffect } from "../../types/action.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { AppliedCondition, Duration, NewId, Provenance, Side } from "../../types/condition.ts";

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

interface Applying {
    context: MaybeContext;
    opponentId: string | null;
}

const OFF_GUARD_SOURCES = new Set(offGuardEffects);

const OFF_GUARD_DESCRIPTION =
    "You're distracted or otherwise unable to focus your full attention on defense. "
    + "You take a -2 circumstance penalty to AC.";

export const provenanceFrom = (context: MaybeContext): Provenance => (context ? {
    actor: { id: context.actorId, name: context.actorName, side: context.actorSide },
    round: context.round ?? null,
    actionName: context.actionName ?? null,
    ...(context.newId ? { newId: context.newId } : {}),
} : {});

//Stamps round and actor onto the turn-relative durations the resolver cannot fill in for itself
export function hydrateDuration(duration: Duration | undefined, context: MaybeContext): Duration {
    if (!duration) return { type: "manual" };
    if (!context) return duration;
    if (ACTOR_CLOCK_DURATIONS.has(duration.type) && !duration.actorId) {
        return { type: duration.type, actorId: context.actorId, actorName: context.actorName, appliedRound: context.round };
    }
    if (duration.type === "startOfTargetTurn" && duration.appliedRound == null) {
        return { type: "startOfTargetTurn", appliedRound: context.round };
    }
    return duration;
}

export const hydrateEffects = (effects: AppliedCondition[] | undefined, context: MaybeContext): AppliedCondition[] =>
    (effects ?? []).map(e => (e.duration ? { ...e, duration: hydrateDuration(e.duration, context) } : e));

//Off-guard is credited to whoever applied the condition that grants it, under an id of its own
function offGuardFrom(feedingSlug: string, effects: AppliedCondition[], provenance: Provenance): AppliedCondition {
    const feeding = effects.find(e => e.slug === feedingSlug)?.source;
    const source = feeding
        ? {
            ...buildConditionSource(OFF_GUARD, {
                actor: feeding.appliedBy, round: feeding.appliedRound, actionName: feeding.appliedByAction, origin: feeding.origin,
            }),
            viaCondition: feedingSlug,
        }
        : buildConditionSource(OFF_GUARD, provenance);
    return { slug: OFF_GUARD, value: 1, description: OFF_GUARD_DESCRIPTION, source };
}

export function manageOffGuard(
    target: Combatant, sourceCondition: string, action: "add" | "remove" = "add", provenance: Provenance = {},
): Combatant {
    const effects = target.effects ?? [];
    const others = (target.offGuardSources ?? []).filter(source => source !== sourceCondition);

    if (action === "remove") {
        return {
            ...target,
            offGuardSources: others,
            effects: others.length === 0 ? effects.filter(e => e.slug !== OFF_GUARD) : effects,
        };
    }
    if (action !== "add") return target;
    const known = target.offGuardSources?.includes(sourceCondition);
    return {
        ...target,
        offGuardSources: known ? target.offGuardSources : [...others, sourceCondition],
        effects: effects.some(e => e.slug === OFF_GUARD) ? effects : [...effects, offGuardFrom(sourceCondition, effects, provenance)],
    };
}

//Luck and averaged modes: the resolver has applied everything but the turn-relative durations and the off-guard sources
export function commitResolved(before: Combatant, resolved: Combatant, context: MaybeContext): Combatant {
    //The resolver's stats have every condition's penalty worked in, so only its hit points are kept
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
        if (had.has(slug) !== has.has(slug)) merged = manageOffGuard(merged, slug, has.has(slug) ? "add" : "remove");
    }
    return merged;
}

function applyHitPoints(char: Combatant, { type, resolvedValue }: AmountEffect): Combatant {
    if (resolvedValue === undefined) return char;
    if (type === "damage") {
        return resolvedValue > 0 ? { ...char, stats: { ...char.stats, ...applyDamageToPools(char.stats, resolvedValue) } } : char;
    }
    const { currentHealth, maxHealth } = char.stats;
    return { ...char, stats: { ...char.stats, currentHealth: Math.min(maxHealth ?? currentHealth ?? 0, currentHealth + resolvedValue) } };
}

function applyPersistentCondition(char: Combatant, slug: string, type: string, effect: ConditionEffect, applying: Applying): Combatant {
    if (isImmuneTo(char, type)) return char;
    const { context, opponentId } = applying;
    const provenance = provenanceFrom(context);
    const duration = hydrateDuration(effect.duration, context);
    const amount = effect.adjustBy ?? 1;

    const existing = char.effects.find(e => e.slug === slug);
    if (!existing) {
        return {
            ...char,
            effects: [...char.effects, {
                slug, value: amount || 1, damageType: type, duration, source: buildConditionSource(slug, provenance),
                ...conditionExtras(effect, opponentId),
            }],
        };
    }
    //PF2e: persistent damage of one type does not stack, the higher amount stands
    if (amount <= existing.value) return char;
    const source = resolveConditionSource(existing, amount, slug, provenance);
    return { ...char, effects: char.effects.map(e => (e.slug === slug ? { ...e, value: amount, duration, source } : e)) };
}

function applyCondition(char: Combatant, slug: string, effect: ConditionEffect, { context, opponentId }: Applying): Combatant {
    if (isImmuneToCondition(char, slug) || isCoveredByHigher(slug, char.effects)) return char;
    const provenance = provenanceFrom(context);
    const level = conditionLevel(slug, effect.adjustBy || 1);
    const duration = hydrateDuration(effect.duration, context);

    const existing = char.effects.find(e => e.slug === slug);
    if (existing) {
        //PF2e: a reapplication keeps the higher level and always refreshes the duration
        const value = Math.max(existing.value, level);
        const source = resolveConditionSource(existing, level, slug, provenance);
        return { ...char, effects: char.effects.map(e => (e.slug === slug ? { ...e, value, duration, source } : e)) };
    }
    const superseded = supersededBy(slug);
    const applied = {
        ...char,
        effects: [...char.effects.filter(e => !superseded.includes(e.slug)), {
            slug, value: level, duration, source: buildConditionSource(slug, provenance), ...conditionExtras(effect, opponentId),
        }],
    };
    return OFF_GUARD_SOURCES.has(slug) ? manageOffGuard(applied, slug, "add") : applied;
}

function removeCondition(char: Combatant, slug: string): Combatant {
    const freed = { ...char, effects: char.effects.filter(e => e.slug !== slug) };
    return OFF_GUARD_SOURCES.has(slug) ? manageOffGuard(freed, slug, "remove") : freed;
}

function applyEffect(char: Combatant, effect: ActionEffect, applying: Applying): Combatant {
    switch (effect.type) {
        case "damage": return effect.category === "persistent" ? char : applyHitPoints(char, effect);
        case "healing": return applyHitPoints(char, effect);
        case "tempHP": return { ...char, stats: grantTempHP(char.stats, effect.value) };
        case "removeCondition": return removeCondition(char, effect.condition.toLowerCase());
        case "addCondition": {
            const slug = effect.condition.toLowerCase();
            return slug.startsWith("persistent ") && effect.damageType
                ? applyPersistentCondition(char, slug, effect.damageType.toLowerCase(), effect, applying)
                : applyCondition(char, slug, effect, applying);
        }
        default: return char;
    }
}

//Choose mode: nothing has been applied until the player picks an outcome
export function applyEffectsToChar(
    char: Combatant, effects: ActionEffect[] | undefined, context: MaybeContext,
    { ignoreHP = false, opponentId = null }: { ignoreHP?: boolean; opponentId?: string | null } = {},
): Combatant {
    const landing = (effects ?? []).filter(e => !(ignoreHP && (e.type === "damage" || e.type === "healing")));
    return landing.reduce(
        (updated, effect) => applyEffect(updated, effect, { context, opponentId }),
        { ...char, stats: { ...char.stats }, effects: [...(char.effects ?? [])] },
    );
}
