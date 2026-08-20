import { ACTOR_ORIGIN, UNRECORDED_ORIGIN } from "../data/conditionOrigins";

/*
    Provenance carried by every applied condition: which combatant applied it, in which round, with
    which action, and a stable id for that application. Damage attribution keys on the id rather than
    the slug, so two casters both applying frightened stay separable in the recap. Mirrored on the
    backend in backend/utility/conditionSource.js - keep the two in sync.
*/

//Same id shape as battle character ids (see battleStoreUtils.createBattleCharacter)
export function newConditionInstanceId(slug) {
    return `${slug}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

//provenance: { actor, round, actionName, origin }, all optional - a manual application has no actor or action
export function buildConditionSource(slug, provenance = {}) {
    const { actor = null, round = null, actionName = null, origin = null } = provenance;
    return {
        instanceId: newConditionInstanceId(slug),
        appliedBy: actor ? { id: actor.id, name: actor.name, side: actor.side } : null,
        appliedRound: round,
        appliedByAction: actionName,
        //What made it happen when no combatant did: flanking and cover credit nobody, and the recap
        //has to keep them apart from a hand application that simply never said (data/conditionOrigins)
        origin: actor ? ACTOR_ORIGIN : (origin ?? UNRECORDED_ORIGIN),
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
