import { RANGED_GROUPS } from "../data/weaponGroups";
import type { ActionModule, DamageEffect, Trait } from "../../../backend/types/action.ts";
import type { Dice } from "../../../backend/utility/diceUtils.ts";

export interface WeaponSheet {
    name: string;
    group: string;
    potency: number | string;
    striking: number | string;
    traits: Trait[];
    targetType?: ActionModule["targetType"];
    actionCost?: number;
    damageType: string;
    number: Dice;
}

export function weaponAction({
    name, group, potency, striking, traits, targetType = "single", actionCost = 1, damageType, number,
}: WeaponSheet): ActionModule {
    const damage: DamageEffect = { type: "damage", damageType, number };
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
