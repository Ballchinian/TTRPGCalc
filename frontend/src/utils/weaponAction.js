import { RANGED_GROUPS } from "../data/weaponGroups";

export function weaponAction({ name, group, potency, striking, traits, targetType = "single", actionCost = 1, damageType, number }) {
    const damage = { type: "damage", damageType, number };
    return {
        name,
        type: "roll",
        category: "weapon",
        group: group || undefined,
        potency: Number(potency) || 0,
        striking: Number(striking) || 0,
        traits,
        targetType,
        actionCost,
        check: { targetStat: "ac", actorStat: RANGED_GROUPS.has(group) ? "dexHit" : "strHit" },
        outcomes: {
            criticalSuccess: { effects: [{ ...damage, multiplier: 2 }] },
            success: { effects: [damage] },
            failure: { effects: [] },
            criticalFailure: { effects: [] },
        },
    };
}
