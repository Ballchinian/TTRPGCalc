/*
    Provenance carried by every applied condition: which combatant applied it, in which round, with
    which action, and a stable id for that application. Damage attribution keys on the id rather than
    the slug, so two casters both applying frightened stay separable in the recap. Mirrored on the
    frontend in frontend/src/utils/conditionSource.js - keep the two in sync.
*/

/*
    Same id shape as battle character ids (see battleStoreUtils.createBattleCharacter). `newId` is the
    run's own factory (modules/encounter/ids.js): an id off the clock cannot be reproduced, and an
    ablation has to be able to name the instance it removed. Absent in live play, where the clock is
    what there is.
*/
export function newConditionInstanceId(slug, newId = null) {
    if (newId) return newId(slug);
    return `${slug}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

//provenance: { actor, round, actionName, origin, newId }, all optional - a manual application has no actor or action
export function buildConditionSource(slug, provenance = {}) {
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
export function resolveConditionSource(existing, newLevel, slug, provenance = {}) {
    if (!existing) return buildConditionSource(slug, provenance);
    if (newLevel > (existing.value ?? 0)) return buildConditionSource(slug, provenance);
    return existing.source ?? buildConditionSource(slug, provenance);
}
