import type { AppliedCondition, ConditionSource, NewId, Provenance } from "../types/condition.ts";

/*
    Provenance carried by every applied condition: which combatant applied it, in which round, with
    which action, and a stable id for that application. Damage attribution keys on the id rather than
    the slug, so two casters both applying frightened stay separable.
*/

/*
    Same id shape as battle character ids (see battleStoreUtils.createBattleCharacter). `newId`
    replaces the clock where a resolve has to be repeatable. Absent in live play.
*/
export function newConditionInstanceId(slug: string, newId: NewId | null = null): string {
    if (newId) return newId(slug);
    return `${slug}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

//provenance: { actor, round, actionName, origin, newId }, all optional - a manual application has no actor or action
export function buildConditionSource(slug: string, provenance: Provenance = {}): ConditionSource {
    const { actor = null, round = null, actionName = null, origin = null, newId = null } = provenance;
    return {
        instanceId: newConditionInstanceId(slug, newId),
        appliedBy: actor ? { id: actor.id, name: actor.name, side: actor.side } : null,
        appliedRound: round,
        appliedByAction: actionName,
        //What made it happen when no combatant did. Everything resolved here has an actor; the
        //field exists so a hand application from the frontend keeps the same shape.
        origin: actor ? "actor" : (origin ?? "unrecorded"),
    };
}

/*
    Which source a reapplication keeps. A higher level means the new applier's value is the one now
    doing the work, so they take the instance over. An equal or lower reapplication only refreshes
    the duration (PF2e), and credit stays with whoever set the value that still stands.
*/
export function resolveConditionSource(
    existing: Pick<AppliedCondition, "value" | "source"> | null | undefined, newLevel: number, slug: string,
    provenance: Provenance = {},
): ConditionSource {
    if (!existing) return buildConditionSource(slug, provenance);
    if (newLevel > (existing.value ?? 0)) return buildConditionSource(slug, provenance);
    return existing.source ?? buildConditionSource(slug, provenance);
}
