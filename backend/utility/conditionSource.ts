import type { AppliedCondition, ConditionSource, NewId, Provenance } from "../types/condition.ts";

export function newConditionInstanceId(slug: string, newId: NewId | null = null): string {
    if (newId) return newId(slug);
    return `${slug}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function buildConditionSource(slug: string, provenance: Provenance = {}): ConditionSource {
    const { actor = null, round = null, actionName = null, origin = null, newId = null } = provenance;
    return {
        instanceId: newConditionInstanceId(slug, newId),
        appliedBy: actor ? { id: actor.id, name: actor.name, side: actor.side } : null,
        appliedRound: round,
        appliedByAction: actionName,
        origin: actor ? "actor" : (origin ?? "unrecorded"),
    };
}

//PF2e: an equal or lower reapplication only refreshes the duration, so the earlier source keeps the credit
export function resolveConditionSource(
    existing: Pick<AppliedCondition, "value" | "source"> | null | undefined, newLevel: number, slug: string,
    provenance: Provenance = {},
): ConditionSource {
    if (!existing) return buildConditionSource(slug, provenance);
    if (newLevel > (existing.value ?? 0)) return buildConditionSource(slug, provenance);
    return existing.source ?? buildConditionSource(slug, provenance);
}
