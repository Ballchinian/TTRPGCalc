/*
    What a resolved action actually does to a character.

    The resolver hands back a candidate result; this is what decides which of it lands. In luck and avg
    mode the backend has already applied everything and only the turn-relative durations and the
    off-guard ledger are left, which is a hundred mechanical lines. In choose mode nothing has been
    applied yet, and this is where the condition hierarchy, the reapplication rules, the temp HP pool
    and the off-guard sourcing live.

    That second half is why this is here rather than in phase 5 with the rest of plan mode. A pinned
    line is choose mode. The loop cannot pin anything until this path exists off the frontend, and the
    premises block is built out of pins, so the whole readout depends on it.

    Ported from frontend/src/utils/applyPendingAction.js with the store taken out: it read the game
    data store for the off-guard list and wrote through updateCharacterInList, and both are arguments
    now. Everything else is the same rules in the same order.
*/

import {
    isCoveredByHigher, supersededBy, CONDITION_PASSTHROUGH,
} from "../resolveActionHelper/actionResolution.js";
import { offGuardEffects } from "../effects/effectModules/effectModules.js";
import { buildConditionSource, resolveConditionSource } from "../../utility/conditionSource.js";
import { applyDamageToPools } from "../../utility/hpPools.js";
import { OFF_GUARD } from "./turn.js";

//The conditions that make a creature off-guard, read off the effect modules rather than served
const OFF_GUARD_SOURCES = new Set(offGuardEffects);

const OFF_GUARD_DESCRIPTION =
    "You're distracted or otherwise unable to focus your full attention on defense. "
    + "You take a -2 circumstance penalty to AC.";

//Durations that run out on the applying creature's turn, so they need to know whose turn that is
const ACTOR_CLOCK_DURATIONS = new Set(["endOfNextTurn", "startOfNextTurn", "sustained"]);

//context: { actorId, actorName, actorSide, round, actionName }, the stamp a condition carries back
export const provenanceFrom = (context) => (context ? {
    actor: { id: context.actorId, name: context.actorName, side: context.actorSide },
    round: context.round ?? null,
    actionName: context.actionName ?? null,
    ...(context.newId ? { newId: context.newId } : {}),
} : {});

//Stamps round and actor onto the turn-relative durations the resolver cannot fill in for itself
export function hydrateDuration(duration, context) {
    if (ACTOR_CLOCK_DURATIONS.has(duration?.type) && !duration.actorId) {
        return context
            ? { type: duration.type, actorId: context.actorId, actorName: context.actorName, appliedRound: context.round }
            : duration;
    }
    if (duration?.type === "startOfTargetTurn" && duration.appliedRound == null) {
        return context ? { type: "startOfTargetTurn", appliedRound: context.round } : duration;
    }
    return duration ?? { type: "manual" };
}

export const hydrateEffects = (effects, context) =>
    (effects ?? []).map(e => (e.duration ? { ...e, duration: hydrateDuration(e.duration, context) } : e));

/*
    Off-guard is granted by another condition, so it inherits that condition's applier rather than
    looking self-applied. It still gets its own instanceId: sharing the feeding condition's id would
    make the two count as one instance in the recap breakdown. A "manual" toggle has no feeding
    condition, so it carries whatever the player named as its source instead, usually flanking, which
    credits nobody.
*/
export function manageOffGuard(target, sourceCondition, action = "add", provenance = {}) {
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
export function commitResolved(before, resolved, context) {
    let merged = { ...before, ...resolved, effects: hydrateEffects(resolved.effects, context) };

    const had = new Set((before.effects ?? []).map(e => e.slug));
    const has = new Set(merged.effects.map(e => e.slug));
    for (const slug of OFF_GUARD_SOURCES) {
        if (!had.has(slug) && has.has(slug)) merged = manageOffGuard(merged, slug, "add");
        if (had.has(slug) && !has.has(slug)) merged = manageOffGuard(merged, slug, "remove");
    }
    return merged;
}

//What a one-sided condition is aimed at, and anything the action pinned to it
function conditionExtras(effect, opponentId) {
    const extras = {};
    if (effect.against === "opponent" && opponentId) extras.against = [opponentId];
    for (const key of CONDITION_PASSTHROUGH) if (effect[key] != null) extras[key] = effect[key];
    return extras;
}

/*
    The choose path, and so the pinned-line path. Nothing has been applied yet, so every rule about
    what a condition does when it meets one already there is enforced here.
*/
export function applyEffectsToChar(char, effects, context, { ignoreHP = false, opponentId = null } = {}) {
    const provenance = provenanceFrom(context);
    let updated = { ...char, stats: { ...char.stats }, effects: [...(char.effects ?? [])] };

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

            //Skip if a more severe condition already makes this one redundant
            if (isCoveredByHigher(condName, updated.effects)) continue;
            const duration = hydrateDuration(effect.duration, context);
            const existing = updated.effects.find(e => e.slug === condName);
            if (existing) {
                //Apply the highest level; a reapplication always refreshes the duration
                const newValue = Math.max(existing.value, effect.adjustBy ?? 1);
                const source = resolveConditionSource(existing, effect.adjustBy ?? 1, condName, provenance);
                updated.effects = updated.effects.map(e => (e.slug === condName ? { ...e, value: newValue, duration, source } : e));
            } else {
                //Remove the less severe conditions this one supersedes
                const toRemove = new Set(supersededBy(condName));
                if (toRemove.size) updated.effects = updated.effects.filter(e => !toRemove.has(e.slug));
                updated.effects = [...updated.effects, {
                    slug: condName, value: effect.adjustBy || 1, duration,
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
