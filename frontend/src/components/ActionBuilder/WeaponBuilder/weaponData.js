import { RANGED_GROUPS } from "../../../data/weaponGroups";
import dmgDieToString from "../../../utils/dmgDieToString";
import parseDmgDie from "../../../utils/parseDmgDie";

export const BLANK_WEAPON = {
    name: "",
    group: "",
    potency: 0,
    striking: 0,
    damageType: "",
    dice: "",
    traits: [{ name: "attack", label: "Attack", data: undefined }],
    targetType: "single",
    actionCost: 1,
};

export function weaponFromSaved({ name, group, potency, striking, traits, targetType, actionCost, outcomes }) {
    const damage = outcomes?.success?.effects?.[0];
    return {
        name,
        group: group ?? "",
        potency: potency ?? 0,
        striking: striking ?? 0,
        traits: traits ?? [],
        targetType: targetType ?? "single",
        actionCost: actionCost ?? 1,
        damageType: damage?.damageType ?? "",
        dice: dmgDieToString(damage?.number),
    };
}

export function weaponPayload({ name, group, potency, striking, traits, targetType, actionCost, damageType, dice }) {
    const { errors: diceErrors, ...number } = parseDmgDie(dice);
    const errors = { ...diceErrors, ...(!damageType && { damageType: "Damage type is required" }) };
    const damage = { type: "damage", damageType, number };
    return {
        errors,
        payload: {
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
        },
    };
}
